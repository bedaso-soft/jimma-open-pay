import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import defaultLogger from '../../utils/logger.js';
import { PERMISSIONS, hasPermission } from '../memberships/permissions.js';
import { assertAdapterCapability } from '../providers/adapters/provider-adapter.interface.js';
import WebhookEvent, { serializeWebhookEvent } from './webhook-event.model.js';

export const createWebhookEventRepository = () => ({
  async create(data) {
    const doc = await WebhookEvent.create(data);
    return doc.toObject();
  },

  async findByProviderAndEventId(providerCode, eventId) {
    return WebhookEvent.findOne({
      providerCode: providerCode.toLowerCase(),
      eventId,
    }).lean();
  },

  async updateById(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return WebhookEvent.findByIdAndUpdate(id, updates, { new: true }).lean();
  },

  async listByScope({ accountId, ownerUserId, workspaceIds = [] }) {
    const filter = {};
    if (accountId) {
      filter.accountId = accountId;
    } else if (workspaceIds.length > 0 && ownerUserId) {
      filter.$or = [
        { ownerUserId },
        { workspaceId: { $in: workspaceIds } },
      ];
    } else if (workspaceIds.length > 0) {
      filter.workspaceId = { $in: workspaceIds };
    } else if (ownerUserId) {
      filter.ownerUserId = ownerUserId;
    }

    return WebhookEvent.find(filter).sort({ receivedAt: -1 }).lean();
  },
});

export const createWebhookService = ({
  env,
  webhookEventRepository = createWebhookEventRepository(),
  providerRegistry,
  providerConnectionRepository,
  paymentAttemptRepository,
  paymentRequestRepository,
  transactionService,
  accountRepository,
  membershipRepository,
  credentialCipher,
  logger = defaultLogger,
}) => {
  const decryptCredentials = (connection) => {
    if (!connection?.encryptedCredentials || !credentialCipher) {
      return {};
    }
    return credentialCipher.decryptJson(connection.encryptedCredentials);
  };

  const ingestWebhook = async ({ providerCode, headers, payload, rawBody }) => {
    const adapter = providerRegistry.get(providerCode);
    assertAdapterCapability(adapter, 'webhooks');

    if (adapter.isSimulated && !env.ALLOW_MOCK_PROVIDER) {
      throw ApiError.forbidden(
        'Simulated mock webhooks are disabled in this environment'
      );
    }

    const parsed = await adapter.parseWebhook({ headers, payload, rawBody });
    const attempt = await paymentAttemptRepository.findByProviderReference(
      adapter.code,
      parsed.providerReference
    );

    const connection = attempt
      ? await providerConnectionRepository.findById(
          String(attempt.connectionId),
          { includeCredentials: true }
        )
      : null;

    const credentials = connection ? decryptCredentials(connection) : {};
    if (
      connection &&
      typeof adapter.verifyWebhookSignature === 'function'
    ) {
      await adapter.verifyWebhookSignature({
        headers,
        payload,
        rawBody,
        connection,
        credentials,
      });
    }

    const existing = await webhookEventRepository.findByProviderAndEventId(
      adapter.code,
      parsed.eventId
    );

    if (existing) {
      return {
        deduplicated: true,
        event: serializeWebhookEvent(existing),
        transaction: null,
        receipt: null,
      };
    }

    const request = attempt
      ? await paymentRequestRepository.findById(String(attempt.paymentRequestId))
      : null;

    const now = new Date();
    let eventRecord;
    try {
      eventRecord = await webhookEventRepository.create({
        providerCode: adapter.code,
        eventId: parsed.eventId,
        providerReference: parsed.providerReference,
        eventType: parsed.eventType,
        status: parsed.status ?? null,
        amountMinor: parsed.amountMinor ?? null,
        currency: parsed.currency ?? null,
        isSimulated: Boolean(adapter.isSimulated),
        processingStatus: attempt ? 'processed' : 'ignored',
        paymentAttemptId: attempt ? String(attempt._id ?? attempt.id) : null,
        accountId: attempt ? String(attempt.accountId) : null,
        workspaceId: attempt?.workspaceId ? String(attempt.workspaceId) : null,
        ownerUserId: request?.ownerUserId ? String(request.ownerUserId) : null,
        errorMessage: attempt ? null : 'No matching payment attempt found',
        receivedAt: now,
        processedAt: now,
      });
    } catch (error) {
      if (error?.code === 11000) {
        const raced = await webhookEventRepository.findByProviderAndEventId(
          adapter.code,
          parsed.eventId
        );
        return {
          deduplicated: true,
          event: serializeWebhookEvent(raced),
          transaction: null,
          receipt: null,
        };
      }
      throw error;
    }

    if (!attempt || !request) {
      logger.warn('Webhook received for unknown payment attempt', {
        providerCode: adapter.code,
        eventId: parsed.eventId,
        providerReference: parsed.providerReference,
      });
      return {
        deduplicated: false,
        event: serializeWebhookEvent(eventRecord),
        transaction: null,
        receipt: null,
      };
    }

    const eventIdDb = String(eventRecord._id ?? eventRecord.id);

    if (attempt.status === 'succeeded') {
      const ledger = await transactionService.recordVerifiedPayment({
        attempt,
        request,
        verificationSource: 'webhook',
      });
      const updatedEvent = await webhookEventRepository.updateById(eventIdDb, {
        processingStatus: 'duplicate',
        transactionId: ledger.transaction?.id ?? null,
        errorMessage: 'Payment attempt was already verified',
        processedAt: new Date(),
      });
      return {
        deduplicated: false,
        event: serializeWebhookEvent(updatedEvent || eventRecord),
        transaction: ledger.transaction,
        receipt: ledger.receipt,
      };
    }

    let verification;
    if (adapter.capabilities.paymentVerification && connection) {
      verification = await adapter.verifyPayment({
        connection,
        credentials,
        providerReference: attempt.providerReference,
        expectedAmountMinor: attempt.amountMinor,
        expectedCurrency: attempt.currency,
        forceOutcome:
          connection.isSimulated &&
          env.ALLOW_MOCK_PROVIDER &&
          ['succeeded', 'failed'].includes(parsed.status)
            ? parsed.status
            : undefined,
      });
    } else {
      verification = {
        status: parsed.status,
        amountMinor: parsed.amountMinor ?? attempt.amountMinor,
        currency: parsed.currency ?? attempt.currency,
        amountMatches:
          parsed.amountMinor === null || parsed.amountMinor === attempt.amountMinor,
        currencyMatches:
          parsed.currency === null || parsed.currency === attempt.currency,
      };
    }

    if (
      !verification.currencyMatches ||
      (verification.status === 'succeeded' && !verification.amountMatches)
    ) {
      await paymentAttemptRepository.transitionPendingToFailed(
        String(attempt._id ?? attempt.id),
        {
          failureReason: 'Webhook/provider amount or currency mismatch',
          verificationSource: 'webhook',
        }
      );
      const failedEvent = await webhookEventRepository.updateById(eventIdDb, {
        processingStatus: 'failed',
        errorMessage: 'Webhook/provider amount or currency mismatch',
        processedAt: new Date(),
      });
      return {
        deduplicated: false,
        event: serializeWebhookEvent(failedEvent || eventRecord),
        transaction: null,
        receipt: null,
      };
    }

    if (verification.status === 'succeeded') {
      const updatedAttempt =
        await paymentAttemptRepository.transitionPendingToSucceeded(
          String(attempt._id ?? attempt.id),
          {
            verifiedAt: new Date(),
            verifiedAmountMinor: verification.amountMinor ?? attempt.amountMinor,
            verifiedCurrency: verification.currency ?? attempt.currency,
            verificationSource: 'webhook',
          }
        );

      if (updatedAttempt) {
        await paymentRequestRepository.recordVerifiedPayment(
          String(request._id ?? request.id),
          {
            amountMinor: attempt.amountMinor,
            markCompleted: !request.allowMultiplePayments,
          }
        );
      }

      const finalAttempt =
        updatedAttempt ||
        (await paymentAttemptRepository.findById(
          String(attempt._id ?? attempt.id)
        ));

      const ledger = await transactionService.recordVerifiedPayment({
        attempt: finalAttempt,
        request,
        verificationSource: 'webhook',
      });

      const updatedEvent = await webhookEventRepository.updateById(eventIdDb, {
        processingStatus: 'processed',
        transactionId: ledger.transaction?.id ?? null,
        processedAt: new Date(),
      });

      return {
        deduplicated: false,
        event: serializeWebhookEvent(updatedEvent || eventRecord),
        transaction: ledger.transaction,
        receipt: ledger.receipt,
      };
    }

    if (verification.status === 'failed') {
      await paymentAttemptRepository.transitionPendingToFailed(
        String(attempt._id ?? attempt.id),
        {
          failureReason:
            verification.failureReason || 'Provider webhook reported failure',
          verificationSource: 'webhook',
        }
      );
    }

    const processedEvent = await webhookEventRepository.updateById(eventIdDb, {
      processingStatus: 'processed',
      processedAt: new Date(),
    });

    return {
      deduplicated: false,
      event: serializeWebhookEvent(processedEvent || eventRecord),
      transaction: null,
      receipt: null,
    };
  };

  const listWebhookEvents = async ({ userId, accountId, workspaceId }) => {
    if (accountId) {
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
      } else {
        const membership = await membershipRepository.findByWorkspaceAndUser(
          String(account.workspaceId),
          userId
        );
        if (
          !membership ||
          membership.status !== 'active' ||
          !hasPermission(membership.role, PERMISSIONS.PAYMENTS_READ)
        ) {
          throw ApiError.forbidden('Insufficient permissions');
        }
      }

      const items = await webhookEventRepository.listByScope({ accountId });
      return items.map(serializeWebhookEvent);
    }

    if (workspaceId) {
      const membership = await membershipRepository.findByWorkspaceAndUser(
        workspaceId,
        userId
      );
      if (
        !membership ||
        membership.status !== 'active' ||
        !hasPermission(membership.role, PERMISSIONS.PAYMENTS_READ)
      ) {
        throw ApiError.forbidden('Insufficient permissions');
      }
      const items = await webhookEventRepository.listByScope({
        workspaceIds: [workspaceId],
      });
      return items.map(serializeWebhookEvent);
    }

    const memberships = await membershipRepository.listActiveByUser(userId);
    const readableWorkspaceIds = memberships
      .filter((item) => hasPermission(item.role, PERMISSIONS.PAYMENTS_READ))
      .map((item) => String(item.workspaceId));

    const items = await webhookEventRepository.listByScope({
      ownerUserId: userId,
      workspaceIds: readableWorkspaceIds,
    });
    return items.map(serializeWebhookEvent);
  };

  return {
    ingestWebhook,
    listWebhookEvents,
  };
};
