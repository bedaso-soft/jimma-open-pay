import crypto from 'node:crypto';
import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import defaultLogger from '../../utils/logger.js';
import { assertValidMinorAmount } from '../../utils/money.js';
import { PERMISSIONS, hasPermission } from '../memberships/permissions.js';
import { assertAdapterCapability } from '../providers/adapters/provider-adapter.interface.js';
import Transaction, { serializeTransaction } from './transaction.model.js';

const generateTransactionReference = () =>
  `JOP-TXN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

export const createTransactionRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await Transaction.create(data);
    return doc.toObject();
  },

  async findById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return Transaction.findById(id).lean();
  },

  async findByAttemptId(paymentAttemptId) {
    if (!mongoose.Types.ObjectId.isValid(paymentAttemptId)) {
      return null;
    }
    return Transaction.findOne({ paymentAttemptId }).lean();
  },

  async findByProviderReference(providerCode, providerReference) {
    return Transaction.findOne({
      providerCode: providerCode.toLowerCase(),
      providerReference,
    }).lean();
  },

  async attachReceiptId(transactionId, receiptId) {
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      return null;
    }
    return Transaction.findByIdAndUpdate(
      transactionId,
      { receiptId },
      { new: true }
    ).lean();
  },

  async recordRefund(
    transactionId,
    {
      expectedPrevRefundedMinor,
      nextRefundedAmountMinor,
      nextStatus,
      refundEntry,
    }
  ) {
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      return null;
    }
    return Transaction.findOneAndUpdate(
      {
        _id: transactionId,
        status: 'verified',
        $or: [
          { refundedAmountMinor: expectedPrevRefundedMinor },
          ...(expectedPrevRefundedMinor === 0
            ? [{ refundedAmountMinor: { $exists: false } }]
            : []),
        ],
      },
      {
        $set: {
          refundedAmountMinor: nextRefundedAmountMinor,
          status: nextStatus,
        },
        $push: { refunds: refundEntry },
      },
      { new: true }
    ).lean();
  },

  async listByScope({
    accountId,
    ownerUserId,
    workspaceIds = [],
    providerCode,
    status,
    isSimulated,
  }) {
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

    if (providerCode) {
      filter.providerCode = providerCode;
    }
    if (status) {
      filter.status = status;
    }
    if (typeof isSimulated === 'boolean') {
      filter.isSimulated = isSimulated;
    }

    return Transaction.find(filter).sort({ verifiedAt: -1 }).lean();
  },
});

export const createTransactionService = ({
  transactionRepository = createTransactionRepository(),
  accountRepository,
  membershipRepository,
  receiptService,
  providerConnectionRepository,
  providerRegistry,
  credentialCipher,
  auditService,
  env,
  logger = defaultLogger,
}) => {
  const assertAccountReadAccess = async ({ accountId, userId }) => {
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
      return;
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      String(account.workspaceId),
      userId
    );
    if (
      !membership ||
      membership.status !== 'active' ||
      !hasPermission(membership.role, PERMISSIONS.PAYMENTS_READ)
    ) {
      throw ApiError.forbidden(
        'Insufficient permissions to view transactions for this account'
      );
    }
  };

  const recordVerifiedPayment = async ({
    attempt,
    request,
    verificationSource,
    providerFeeMinor = 0,
  }) => {
    const attemptId = String(attempt._id ?? attempt.id);
    const existing = await transactionRepository.findByAttemptId(attemptId);

    if (existing) {
      const existingReceipt = await receiptService.ensureReceiptForTransaction({
        transaction: existing,
        request,
      });
      const updatedTx =
        !existing.receiptId && existingReceipt
          ? await transactionRepository.attachReceiptId(
              String(existing._id ?? existing.id),
              existingReceipt.id
            )
          : existing;
      return {
        transaction: serializeTransaction(updatedTx || existing),
        receipt: existingReceipt,
        created: false,
      };
    }

    const netAmountMinor = attempt.amountMinor - providerFeeMinor;
    if (netAmountMinor < 0) {
      throw ApiError.conflict('Provider fee exceeds verified transaction amount');
    }

    let createdTx;
    try {
      createdTx = await transactionRepository.create({
        transactionReference: generateTransactionReference(),
        paymentAttemptId: attemptId,
        paymentRequestId: String(request._id ?? request.id),
        accountId: String(attempt.accountId),
        workspaceId: attempt.workspaceId ? String(attempt.workspaceId) : null,
        ownerType: request.ownerType,
        ownerUserId: request.ownerUserId ? String(request.ownerUserId) : null,
        connectionId: String(
          attempt.destinationConnectionId ?? attempt.connectionId
        ),
        providerCode: attempt.destinationProviderCode || attempt.providerCode,
        senderProviderCode:
          attempt.senderProviderCode ||
          attempt.destinationProviderCode ||
          attempt.providerCode,
        destinationConnectionId: String(
          attempt.destinationConnectionId ?? attempt.connectionId
        ),
        destinationProviderCode:
          attempt.destinationProviderCode || attempt.providerCode,
        destinationLabel: attempt.destinationLabel ?? null,
        routeType: attempt.routeType || 'direct',
        providerReference: attempt.providerReference || attemptId,
        isSimulated: Boolean(attempt.isSimulated),
        amountMinor: attempt.amountMinor,
        providerFeeMinor,
        netAmountMinor,
        currency: attempt.currency,
        status: 'verified',
        verificationSource,
        verifiedAt: attempt.verifiedAt ? new Date(attempt.verifiedAt) : new Date(),
        payerLabel: attempt.payerLabel ?? null,
      });
    } catch (error) {
      if (error?.code === 11000) {
        const raced = await transactionRepository.findByAttemptId(attemptId);
        if (raced) {
          const receipt = await receiptService.ensureReceiptForTransaction({
            transaction: raced,
            request,
          });
          return {
            transaction: serializeTransaction(raced),
            receipt,
            created: false,
          };
        }
      }
      throw error;
    }

    const receipt = await receiptService.ensureReceiptForTransaction({
      transaction: createdTx,
      request,
    });

    const txWithReceipt = receipt
      ? await transactionRepository.attachReceiptId(
          String(createdTx._id ?? createdTx.id),
          receipt.id
        )
      : createdTx;

    logger.info('Verified transaction recorded', {
      transactionId: String(createdTx._id ?? createdTx.id),
      transactionReference: createdTx.transactionReference,
      providerCode: createdTx.providerCode,
      isSimulated: Boolean(createdTx.isSimulated),
      amountMinor: createdTx.amountMinor,
      currency: createdTx.currency,
    });

    return {
      transaction: serializeTransaction(txWithReceipt || createdTx),
      receipt,
      created: true,
    };
  };

  const listTransactions = async ({
    userId,
    accountId,
    workspaceId,
    providerCode,
    status,
    isSimulated,
  }) => {
    const simulatedFilter =
      isSimulated === 'true' ? true : isSimulated === 'false' ? false : undefined;

    if (accountId) {
      await assertAccountReadAccess({ accountId, userId });
      const items = await transactionRepository.listByScope({
        accountId,
        providerCode,
        status,
        isSimulated: simulatedFilter,
      });
      return items.map(serializeTransaction);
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
        throw ApiError.forbidden(
          'Insufficient permissions to view transactions in this workspace'
        );
      }

      const items = await transactionRepository.listByScope({
        workspaceIds: [workspaceId],
        providerCode,
        status,
        isSimulated: simulatedFilter,
      });
      return items.map(serializeTransaction);
    }

    const memberships = await membershipRepository.listActiveByUser(userId);
    const readableWorkspaceIds = memberships
      .filter((item) => hasPermission(item.role, PERMISSIONS.PAYMENTS_READ))
      .map((item) => String(item.workspaceId));

    const items = await transactionRepository.listByScope({
      ownerUserId: userId,
      workspaceIds: readableWorkspaceIds,
      providerCode,
      status,
      isSimulated: simulatedFilter,
    });
    return items.map(serializeTransaction);
  };

  const getTransaction = async ({ transactionId, userId }) => {
    if (!transactionRepository.isValidId(transactionId)) {
      throw ApiError.badRequest('Invalid transaction identifier');
    }

    const tx = await transactionRepository.findById(transactionId);
    if (!tx) {
      throw ApiError.notFound('Transaction not found');
    }

    if (tx.ownerType === 'user') {
      if (String(tx.ownerUserId) !== String(userId)) {
        throw ApiError.forbidden('You do not have access to this transaction');
      }
      return serializeTransaction(tx);
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      String(tx.workspaceId),
      userId
    );
    if (
      !membership ||
      membership.status !== 'active' ||
      !hasPermission(membership.role, PERMISSIONS.PAYMENTS_READ)
    ) {
      throw ApiError.forbidden('You do not have access to this transaction');
    }

    return serializeTransaction(tx);
  };

  const refundTransaction = async ({
    transactionId,
    userId,
    amountMinor,
    reason,
  }) => {
    if (!transactionRepository.isValidId(transactionId)) {
      throw ApiError.badRequest('Invalid transaction identifier');
    }

    const tx = await transactionRepository.findById(transactionId);
    if (!tx) {
      throw ApiError.notFound('Transaction not found');
    }

    if (tx.ownerType === 'user') {
      if (String(tx.ownerUserId) !== String(userId)) {
        throw ApiError.forbidden('You do not have access to refund this transaction');
      }
    } else {
      const membership = await membershipRepository.findByWorkspaceAndUser(
        String(tx.workspaceId),
        userId
      );
      if (
        !membership ||
        membership.status !== 'active' ||
        !hasPermission(membership.role, PERMISSIONS.RECONCILIATION_MANAGE)
      ) {
        throw ApiError.forbidden(
          'Insufficient workspace permissions to refund transactions'
        );
      }
    }

    if (tx.status !== 'verified') {
      throw ApiError.conflict(
        `Only verified transactions can be refunded (current status: ${tx.status})`
      );
    }

    const prevRefundedMinor = tx.refundedAmountMinor ?? 0;
    const remainingMinor = tx.amountMinor - prevRefundedMinor;
    if (remainingMinor <= 0) {
      throw ApiError.conflict('Transaction has already been fully refunded');
    }

    const refundAmount =
      amountMinor !== undefined
        ? assertValidMinorAmount(amountMinor)
        : remainingMinor;

    if (refundAmount > remainingMinor) {
      throw ApiError.badRequest(
        `Refund amount (${refundAmount}) exceeds remaining refundable balance (${remainingMinor})`
      );
    }

    if (!providerRegistry || !providerConnectionRepository) {
      throw ApiError.internal('Provider refund dependencies are not configured');
    }

    const connectionId = String(tx.destinationConnectionId ?? tx.connectionId);
    const connection = await providerConnectionRepository.findById(connectionId, {
      includeCredentials: true,
    });
    if (!connection) {
      throw ApiError.notFound('Connected provider for this transaction no longer exists');
    }

    const adapter = providerRegistry.get(
      tx.destinationProviderCode || tx.providerCode
    );
    assertAdapterCapability(adapter, 'refunds');

    if (adapter.isSimulated && env && !env.ALLOW_MOCK_PROVIDER) {
      throw ApiError.forbidden('Simulated provider refunds are disabled in this environment');
    }

    const credentials =
      connection.encryptedCredentials && credentialCipher
        ? credentialCipher.decryptJson(connection.encryptedCredentials)
        : {};

    const providerRefund = await adapter.refundPayment({
      connection,
      credentials,
      providerReference: tx.providerReference,
      amountMinor: refundAmount,
      currency: tx.currency,
      reason: reason?.trim() || null,
    });

    const nextRefundedAmountMinor = prevRefundedMinor + refundAmount;
    const nextStatus =
      nextRefundedAmountMinor >= tx.amountMinor ? 'refunded' : 'verified';

    const refundEntry = {
      refundReference:
        providerRefund.refundReference || `jop_ref_${crypto.randomUUID()}`,
      amountMinor: refundAmount,
      reason: reason?.trim() || null,
      refundedByUserId: String(userId),
      refundedAt: providerRefund.refundedAt
        ? new Date(providerRefund.refundedAt)
        : new Date(),
    };

    const updated = await transactionRepository.recordRefund(
      String(tx._id ?? tx.id),
      {
        expectedPrevRefundedMinor: prevRefundedMinor,
        nextRefundedAmountMinor,
        nextStatus,
        refundEntry,
      }
    );

    if (!updated) {
      throw ApiError.conflict('Transaction refund state changed concurrently; retry');
    }

    logger.info('Transaction refund recorded', {
      transactionId: String(tx._id ?? tx.id),
      refundReference: refundEntry.refundReference,
      refundAmountMinor: refundAmount,
      nextStatus,
    });

    await auditService?.recordEvent({
      action: 'transaction.refunded',
      actorType: 'user',
      actorUserId: String(userId),
      workspaceId: tx.workspaceId ? String(tx.workspaceId) : null,
      accountId: String(tx.accountId),
      resourceType: 'transaction',
      resourceId: String(tx._id ?? tx.id),
      metadata: {
        refundReference: refundEntry.refundReference,
        amountMinor: refundAmount,
        nextStatus,
      },
    });

    return {
      transaction: serializeTransaction(updated),
      refund: refundEntry,
    };
  };

  return {
    recordVerifiedPayment,
    listTransactions,
    getTransaction,
    refundTransaction,
  };
};
