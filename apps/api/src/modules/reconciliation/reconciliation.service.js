import crypto from 'node:crypto';
import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import defaultLogger from '../../utils/logger.js';
import { PERMISSIONS, hasPermission } from '../memberships/permissions.js';
import ReconciliationRun, {
  serializeReconciliationRun,
} from './reconciliation-run.model.js';
import { parseStatementCsv } from './statement-parser.js';

export const createReconciliationRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await ReconciliationRun.create(data);
    return doc.toObject();
  },

  async findById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return ReconciliationRun.findById(id).lean();
  },

  async listByScope({ accountId, ownerUserId, workspaceIds = [] }) {
    const filter = {};
    if (accountId) {
      filter.accountId = accountId;
    } else if (workspaceIds.length > 0 && ownerUserId) {
      filter.$or = [
        { ownerType: 'user', ownerUserId },
        { ownerType: 'workspace', workspaceId: { $in: workspaceIds } },
      ];
    } else if (workspaceIds.length > 0) {
      filter.ownerType = 'workspace';
      filter.workspaceId = { $in: workspaceIds };
    } else if (ownerUserId) {
      filter.ownerType = 'user';
      filter.ownerUserId = ownerUserId;
    }

    return ReconciliationRun.find(filter).sort({ createdAt: -1 }).lean();
  },

  async updateItemResolution(runId, itemId, resolution, needsInvestigation) {
    if (!mongoose.Types.ObjectId.isValid(runId)) {
      return null;
    }
    return ReconciliationRun.findOneAndUpdate(
      { _id: runId, 'items.itemId': itemId },
      {
        $set: {
          'items.$.resolutionStatus': resolution.resolutionStatus,
          'items.$.resolutionNote': resolution.resolutionNote,
          'items.$.resolvedByUserId': resolution.resolvedByUserId,
          'items.$.resolvedAt': resolution.resolvedAt,
          'summary.needsInvestigation': needsInvestigation,
        },
      },
      { new: true }
    ).lean();
  },
});

const buildSummary = (items) => {
  const summary = {
    totalChecked: items.length,
    matched: 0,
    missingInLedger: 0,
    missingAtProvider: 0,
    amountMismatches: 0,
    delayedConfirmations: 0,
    failedOrReversed: 0,
    duplicateNotifications: 0,
    needsInvestigation: 0,
  };

  for (const item of items) {
    if (item.classification === 'matched') summary.matched += 1;
    if (item.classification === 'missing_in_ledger') summary.missingInLedger += 1;
    if (item.classification === 'missing_at_provider') summary.missingAtProvider += 1;
    if (item.classification === 'amount_mismatch') summary.amountMismatches += 1;
    if (item.classification === 'delayed_confirmation') summary.delayedConfirmations += 1;
    if (item.classification === 'failed_or_reversed') summary.failedOrReversed += 1;
    if (item.classification === 'duplicate_notification') {
      summary.duplicateNotifications += 1;
    }
    if (item.resolutionStatus === 'open') summary.needsInvestigation += 1;
  }

  return summary;
};

export const createReconciliationService = ({
  reconciliationRepository = createReconciliationRepository(),
  accountRepository,
  membershipRepository,
  transactionRepository,
  paymentAttemptRepository,
  providerConnectionRepository,
  providerRegistry,
  webhookEventRepository,
  credentialCipher,
  auditService,
  logger = defaultLogger,
}) => {
  const decryptCredentials = (connection) => {
    if (!connection?.encryptedCredentials || !credentialCipher) {
      return {};
    }
    return credentialCipher.decryptJson(connection.encryptedCredentials);
  };

  const assertAccountReconciliationAccess = async ({ accountId, userId }) => {
    if (!accountRepository.isValidId(accountId)) {
      throw ApiError.badRequest('Invalid account identifier');
    }

    const account = await accountRepository.findById(accountId);
    if (!account) {
      throw ApiError.notFound('Account not found');
    }

    if (account.type === 'personal') {
      if (String(account.ownerUserId) !== String(userId)) {
        throw ApiError.forbidden('You do not have access to this account');
      }
      return { account, ownerType: 'user' };
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      String(account.workspaceId),
      userId
    );
    if (
      !membership ||
      membership.status !== 'active' ||
      !hasPermission(membership.role, PERMISSIONS.RECONCILIATION_MANAGE)
    ) {
      throw ApiError.forbidden(
        'Insufficient workspace permissions for reconciliation'
      );
    }

    return { account, ownerType: 'workspace' };
  };

  const runProviderCheck = async ({ accountId, providerCode }) => {
    const attempts = await paymentAttemptRepository.listByAccount(accountId, {
      providerCode,
    });
    const transactions = await transactionRepository.listByScope({
      accountId,
      providerCode,
    });
    const txByAttemptId = new Map(
      transactions.map((tx) => [String(tx.paymentAttemptId), tx])
    );

    const items = [];
    for (const attempt of attempts) {
      const attemptId = String(attempt._id ?? attempt.id);
      const tx = txByAttemptId.get(attemptId) ?? null;

      if (!attempt.providerReference) {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'failed_or_reversed',
          providerCode: attempt.providerCode,
          providerReference: null,
          paymentAttemptId: attemptId,
          transactionId: tx ? String(tx._id ?? tx.id) : null,
          expectedAmountMinor: attempt.amountMinor,
          providerAmountMinor: null,
          currency: attempt.currency,
          notes: 'Attempt has no providerReference',
          resolutionStatus: tx ? 'open' : 'resolved',
        });
        continue;
      }

      const connection = await providerConnectionRepository.findById(
        String(attempt.connectionId),
        { includeCredentials: true }
      );
      const adapter = providerRegistry.has(attempt.providerCode)
        ? providerRegistry.get(attempt.providerCode)
        : null;

      if (
        !adapter ||
        !connection ||
        (!adapter.capabilities.paymentVerification &&
          !adapter.capabilities.statusLookup)
      ) {
        items.push({
          itemId: crypto.randomUUID(),
          classification: tx ? 'matched' : 'delayed_confirmation',
          providerCode: attempt.providerCode,
          providerReference: attempt.providerReference,
          paymentAttemptId: attemptId,
          transactionId: tx ? String(tx._id ?? tx.id) : null,
          expectedAmountMinor: attempt.amountMinor,
          providerAmountMinor: null,
          currency: attempt.currency,
          notes: 'Provider adapter does not support remote status verification',
          resolutionStatus: tx ? 'resolved' : 'open',
        });
        continue;
      }

      const credentials = decryptCredentials(connection);
      let remote;
      try {
        remote = adapter.capabilities.paymentVerification
          ? await adapter.verifyPayment({
              connection,
              credentials,
              providerReference: attempt.providerReference,
              expectedAmountMinor: attempt.amountMinor,
              expectedCurrency: attempt.currency,
            })
          : await adapter.lookupPaymentStatus({
              connection,
              credentials,
              providerReference: attempt.providerReference,
            });
      } catch (error) {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'missing_at_provider',
          providerCode: attempt.providerCode,
          providerReference: attempt.providerReference,
          paymentAttemptId: attemptId,
          transactionId: tx ? String(tx._id ?? tx.id) : null,
          expectedAmountMinor: attempt.amountMinor,
          providerAmountMinor: null,
          currency: attempt.currency,
          notes: `Provider verification lookup failed: ${error.message}`,
          resolutionStatus: 'open',
        });
        continue;
      }

      if (tx && remote.status === 'succeeded') {
        const amountMatches =
          remote.amountMinor === undefined ||
          remote.amountMinor === tx.amountMinor;
        items.push({
          itemId: crypto.randomUUID(),
          classification: amountMatches ? 'matched' : 'amount_mismatch',
          providerCode: attempt.providerCode,
          providerReference: attempt.providerReference,
          paymentAttemptId: attemptId,
          transactionId: String(tx._id ?? tx.id),
          expectedAmountMinor: tx.amountMinor,
          providerAmountMinor: remote.amountMinor ?? tx.amountMinor,
          currency: tx.currency,
          notes: amountMatches
            ? 'Ledger transaction matches authoritative provider record'
            : 'Ledger transaction amount differs from provider record',
          resolutionStatus: amountMatches ? 'resolved' : 'open',
        });
      } else if (tx && ['failed', 'refunded', 'reversed'].includes(remote.status)) {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'failed_or_reversed',
          providerCode: attempt.providerCode,
          providerReference: attempt.providerReference,
          paymentAttemptId: attemptId,
          transactionId: String(tx._id ?? tx.id),
          expectedAmountMinor: tx.amountMinor,
          providerAmountMinor: remote.amountMinor ?? null,
          currency: tx.currency,
          notes: `Provider reports status "${remote.status}" for verified ledger transaction`,
          resolutionStatus: 'open',
        });
      } else if (!tx && remote.status === 'succeeded') {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'missing_in_ledger',
          providerCode: attempt.providerCode,
          providerReference: attempt.providerReference,
          paymentAttemptId: attemptId,
          transactionId: null,
          expectedAmountMinor: attempt.amountMinor,
          providerAmountMinor: remote.amountMinor ?? attempt.amountMinor,
          currency: attempt.currency,
          notes:
            'Provider confirms payment succeeded, but verified ledger transaction is missing',
          resolutionStatus: 'open',
        });
      } else if (!tx && remote.status === 'pending') {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'delayed_confirmation',
          providerCode: attempt.providerCode,
          providerReference: attempt.providerReference,
          paymentAttemptId: attemptId,
          transactionId: null,
          expectedAmountMinor: attempt.amountMinor,
          providerAmountMinor: null,
          currency: attempt.currency,
          notes: 'Payment attempt is still pending provider confirmation',
          resolutionStatus: 'open',
        });
      } else {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'failed_or_reversed',
          providerCode: attempt.providerCode,
          providerReference: attempt.providerReference,
          paymentAttemptId: attemptId,
          transactionId: null,
          expectedAmountMinor: attempt.amountMinor,
          providerAmountMinor: remote.amountMinor ?? null,
          currency: attempt.currency,
          notes: 'Attempt failed consistently on both ledger and provider',
          resolutionStatus: 'resolved',
        });
      }
    }

    if (webhookEventRepository) {
      const webhookEvents = await webhookEventRepository.listByScope({
        accountId,
      });
      for (const evt of webhookEvents) {
        if (
          evt.processingStatus === 'duplicate' &&
          (!providerCode || evt.providerCode === providerCode)
        ) {
          items.push({
            itemId: crypto.randomUUID(),
            classification: 'duplicate_notification',
            providerCode: evt.providerCode,
            providerReference: evt.providerReference,
            paymentAttemptId: evt.paymentAttemptId
              ? String(evt.paymentAttemptId)
              : null,
            transactionId: evt.transactionId ? String(evt.transactionId) : null,
            expectedAmountMinor: evt.amountMinor ?? null,
            providerAmountMinor: evt.amountMinor ?? null,
            currency: evt.currency ?? 'ETB',
            notes: `Duplicate webhook notification recorded (eventId: ${evt.eventId})`,
            resolutionStatus: 'resolved',
          });
        }
      }
    }

    return items;
  };

  const runStatementImport = async ({
    accountId,
    providerCode,
    providerRecords = [],
  }) => {
    const transactions = await transactionRepository.listByScope({
      accountId,
      providerCode,
    });
    const attempts = await paymentAttemptRepository.listByAccount(accountId, {
      providerCode,
    });

    const txByRef = new Map(
      transactions.map((tx) => [tx.providerReference, tx])
    );
    const attemptByRef = new Map(
      attempts
        .filter((a) => a.providerReference)
        .map((a) => [a.providerReference, a])
    );
    const seenProviderRefs = new Set();
    const items = [];

    for (const record of providerRecords) {
      seenProviderRefs.add(record.providerReference);
      const tx = txByRef.get(record.providerReference) ?? null;
      const attempt = attemptByRef.get(record.providerReference) ?? null;

      if (record.status === 'succeeded') {
        if (!tx) {
          items.push({
            itemId: crypto.randomUUID(),
            classification: 'missing_in_ledger',
            providerCode,
            providerReference: record.providerReference,
            paymentAttemptId: attempt ? String(attempt._id ?? attempt.id) : null,
            transactionId: null,
            expectedAmountMinor: attempt?.amountMinor ?? null,
            providerAmountMinor: record.amountMinor,
            currency: record.currency,
            notes: 'Provider statement shows succeeded payment with no ledger transaction',
            resolutionStatus: 'open',
          });
        } else if (
          tx.amountMinor !== record.amountMinor ||
          tx.currency !== record.currency
        ) {
          items.push({
            itemId: crypto.randomUUID(),
            classification: 'amount_mismatch',
            providerCode,
            providerReference: record.providerReference,
            paymentAttemptId: String(tx.paymentAttemptId),
            transactionId: String(tx._id ?? tx.id),
            expectedAmountMinor: tx.amountMinor,
            providerAmountMinor: record.amountMinor,
            currency: record.currency,
            notes: 'Ledger transaction amount/currency differs from provider statement',
            resolutionStatus: 'open',
          });
        } else {
          items.push({
            itemId: crypto.randomUUID(),
            classification: 'matched',
            providerCode,
            providerReference: record.providerReference,
            paymentAttemptId: String(tx.paymentAttemptId),
            transactionId: String(tx._id ?? tx.id),
            expectedAmountMinor: tx.amountMinor,
            providerAmountMinor: record.amountMinor,
            currency: tx.currency,
            notes: 'Statement record matches ledger transaction',
            resolutionStatus: 'resolved',
          });
        }
      } else if (tx && ['failed', 'reversed', 'refunded'].includes(record.status)) {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'failed_or_reversed',
          providerCode,
          providerReference: record.providerReference,
          paymentAttemptId: String(tx.paymentAttemptId),
          transactionId: String(tx._id ?? tx.id),
          expectedAmountMinor: tx.amountMinor,
          providerAmountMinor: record.amountMinor,
          currency: record.currency,
          notes: `Provider statement reports "${record.status}" while ledger transaction exists`,
          resolutionStatus: 'open',
        });
      } else if (!tx && record.status === 'pending') {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'delayed_confirmation',
          providerCode,
          providerReference: record.providerReference,
          paymentAttemptId: attempt ? String(attempt._id ?? attempt.id) : null,
          transactionId: null,
          expectedAmountMinor: attempt?.amountMinor ?? null,
          providerAmountMinor: record.amountMinor,
          currency: record.currency,
          notes: 'Provider statement reports payment pending',
          resolutionStatus: 'open',
        });
      }
    }

    for (const tx of transactions) {
      if (!seenProviderRefs.has(tx.providerReference)) {
        items.push({
          itemId: crypto.randomUUID(),
          classification: 'missing_at_provider',
          providerCode: tx.providerCode,
          providerReference: tx.providerReference,
          paymentAttemptId: String(tx.paymentAttemptId),
          transactionId: String(tx._id ?? tx.id),
          expectedAmountMinor: tx.amountMinor,
          providerAmountMinor: null,
          currency: tx.currency,
          notes: 'Verified ledger transaction missing from provider statement',
          resolutionStatus: 'open',
        });
      }
    }

    return items;
  };

  const createRun = async ({
    userId,
    accountId,
    mode,
    providerCode = null,
    providerRecords,
    csvText,
  }) => {
    const { account, ownerType } = await assertAccountReconciliationAccess({
      accountId,
      userId,
    });

    const normalizedRecords =
      Array.isArray(providerRecords) && providerRecords.length > 0
        ? providerRecords
        : csvText
          ? parseStatementCsv(csvText)
          : [];

    const items =
      mode === 'provider_check'
        ? await runProviderCheck({ accountId, providerCode })
        : await runStatementImport({
            accountId,
            providerCode,
            providerRecords: normalizedRecords,
          });

    const summary = buildSummary(items);

    const run = await reconciliationRepository.create({
      mode,
      accountId: String(account._id ?? account.id),
      ownerType,
      ownerUserId: ownerType === 'user' ? String(account.ownerUserId) : null,
      workspaceId:
        ownerType === 'workspace' ? String(account.workspaceId) : null,
      createdByUserId: userId,
      providerCode,
      summary,
      items,
    });

    logger.info('Reconciliation run completed', {
      runId: String(run._id ?? run.id),
      mode,
      accountId: String(account._id ?? account.id),
      needsInvestigation: summary.needsInvestigation,
    });

    await auditService?.recordEvent({
      action: 'reconciliation.run_created',
      actorType: 'user',
      actorUserId: String(userId),
      workspaceId:
        ownerType === 'workspace' ? String(account.workspaceId) : null,
      accountId: String(account._id ?? account.id),
      resourceType: 'reconciliation_run',
      resourceId: String(run._id ?? run.id),
      metadata: { mode, providerCode, summary },
    });

    return serializeReconciliationRun(run);
  };

  const listRuns = async ({ userId, accountId, workspaceId }) => {
    if (accountId) {
      await assertAccountReconciliationAccess({ accountId, userId });
      const runs = await reconciliationRepository.listByScope({ accountId });
      return runs.map(serializeReconciliationRun);
    }

    if (workspaceId) {
      const membership = await membershipRepository.findByWorkspaceAndUser(
        workspaceId,
        userId
      );
      if (
        !membership ||
        membership.status !== 'active' ||
        !hasPermission(membership.role, PERMISSIONS.RECONCILIATION_MANAGE)
      ) {
        throw ApiError.forbidden(
          'Insufficient workspace permissions for reconciliation'
        );
      }
      const runs = await reconciliationRepository.listByScope({
        workspaceIds: [workspaceId],
      });
      return runs.map(serializeReconciliationRun);
    }

    const memberships = await membershipRepository.listActiveByUser(userId);
    const allowedWorkspaceIds = memberships
      .filter((item) =>
        hasPermission(item.role, PERMISSIONS.RECONCILIATION_MANAGE)
      )
      .map((item) => String(item.workspaceId));

    const runs = await reconciliationRepository.listByScope({
      ownerUserId: userId,
      workspaceIds: allowedWorkspaceIds,
    });
    return runs.map(serializeReconciliationRun);
  };

  const getRun = async ({ runId, userId }) => {
    if (!reconciliationRepository.isValidId(runId)) {
      throw ApiError.badRequest('Invalid reconciliation run identifier');
    }

    const run = await reconciliationRepository.findById(runId);
    if (!run) {
      throw ApiError.notFound('Reconciliation run not found');
    }

    await assertAccountReconciliationAccess({
      accountId: String(run.accountId),
      userId,
    });

    return serializeReconciliationRun(run);
  };

  const resolveItem = async ({
    runId,
    itemId,
    userId,
    resolutionStatus,
    resolutionNote,
  }) => {
    const run = await getRun({ runId, userId });
    const targetItem = run.items.find((item) => item.itemId === itemId);
    if (!targetItem) {
      throw ApiError.notFound('Reconciliation item not found');
    }

    const remainingOpen = run.items.filter((item) =>
      item.itemId === itemId ? false : item.resolutionStatus === 'open'
    ).length;

    const updated = await reconciliationRepository.updateItemResolution(
      runId,
      itemId,
      {
        resolutionStatus,
        resolutionNote,
        resolvedByUserId: String(userId),
        resolvedAt: new Date(),
      },
      remainingOpen
    );

    logger.info('Reconciliation item resolution recorded', {
      runId,
      itemId,
      resolutionStatus,
      userId: String(userId),
    });

    await auditService?.recordEvent({
      action: 'reconciliation.item_resolved',
      actorType: 'user',
      actorUserId: String(userId),
      workspaceId: run.workspaceId ? String(run.workspaceId) : null,
      accountId: String(run.accountId),
      resourceType: 'reconciliation_run',
      resourceId: String(runId),
      metadata: { itemId, resolutionStatus },
    });

    return serializeReconciliationRun(updated);
  };

  return {
    createRun,
    listRuns,
    getRun,
    resolveItem,
  };
};
