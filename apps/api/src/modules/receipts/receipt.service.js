import crypto from 'node:crypto';
import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import { PERMISSIONS, hasPermission } from '../memberships/permissions.js';
import Receipt, {
  serializeGuestReceipt,
  serializeReceipt,
} from './receipt.model.js';

const generateReceiptNumber = () =>
  `JOP-RCP-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

export const createReceiptRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await Receipt.create(data);
    return doc.toObject();
  },

  async findById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return Receipt.findById(id).lean();
  },

  async findByTransactionId(transactionId) {
    if (!mongoose.Types.ObjectId.isValid(transactionId)) {
      return null;
    }
    return Receipt.findOne({ transactionId }).lean();
  },

  async findByAttemptId(paymentAttemptId) {
    if (!mongoose.Types.ObjectId.isValid(paymentAttemptId)) {
      return null;
    }
    return Receipt.findOne({ paymentAttemptId }).lean();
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

    return Receipt.find(filter).sort({ issuedAt: -1 }).lean();
  },
});

export const createReceiptService = ({
  receiptRepository = createReceiptRepository(),
  accountRepository,
  membershipRepository,
}) => {
  const ensureReceiptForTransaction = async ({ transaction, request }) => {
    const transactionId = String(transaction._id ?? transaction.id);
    const existing = await receiptRepository.findByTransactionId(transactionId);
    if (existing) {
      return serializeReceipt(existing);
    }

    try {
      const created = await receiptRepository.create({
        receiptNumber: generateReceiptNumber(),
        transactionId,
        paymentAttemptId: String(transaction.paymentAttemptId),
        paymentRequestId: String(transaction.paymentRequestId),
        accountId: String(transaction.accountId),
        workspaceId: transaction.workspaceId
          ? String(transaction.workspaceId)
          : null,
        ownerType: transaction.ownerType,
        ownerUserId: transaction.ownerUserId
          ? String(transaction.ownerUserId)
          : null,
        receiverDisplayName: request.receiverDisplayName,
        requestTitle: request.title,
        purpose: request.purpose,
        amountMinor: transaction.amountMinor,
        currency: transaction.currency,
        providerCode:
          transaction.destinationProviderCode || transaction.providerCode,
        senderProviderCode:
          transaction.senderProviderCode ||
          transaction.destinationProviderCode ||
          transaction.providerCode,
        destinationProviderCode:
          transaction.destinationProviderCode || transaction.providerCode,
        destinationLabel: transaction.destinationLabel ?? null,
        routeType: transaction.routeType || 'direct',
        providerReference: transaction.providerReference,
        isSimulated: Boolean(transaction.isSimulated),
        verificationSource: transaction.verificationSource,
        verifiedAt: transaction.verifiedAt,
        issuedAt: new Date(),
        payerLabel: transaction.payerLabel ?? null,
        status: 'issued',
      });
      return serializeReceipt(created);
    } catch (error) {
      if (error?.code === 11000) {
        const raced = await receiptRepository.findByTransactionId(transactionId);
        if (raced) {
          return serializeReceipt(raced);
        }
      }
      throw error;
    }
  };

  const listReceipts = async ({ userId, accountId, workspaceId }) => {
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

      const items = await receiptRepository.listByScope({ accountId });
      return items.map(serializeReceipt);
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
      const items = await receiptRepository.listByScope({
        workspaceIds: [workspaceId],
      });
      return items.map(serializeReceipt);
    }

    const memberships = await membershipRepository.listActiveByUser(userId);
    const readableWorkspaceIds = memberships
      .filter((item) => hasPermission(item.role, PERMISSIONS.PAYMENTS_READ))
      .map((item) => String(item.workspaceId));

    const items = await receiptRepository.listByScope({
      ownerUserId: userId,
      workspaceIds: readableWorkspaceIds,
    });
    return items.map(serializeReceipt);
  };

  const getReceipt = async ({ receiptId, userId }) => {
    if (!receiptRepository.isValidId(receiptId)) {
      throw ApiError.badRequest('Invalid receipt identifier');
    }

    const receipt = await receiptRepository.findById(receiptId);
    if (!receipt) {
      throw ApiError.notFound('Receipt not found');
    }

    if (receipt.ownerType === 'user') {
      if (String(receipt.ownerUserId) !== String(userId)) {
        throw ApiError.forbidden('You do not have access to this receipt');
      }
      return serializeReceipt(receipt);
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      String(receipt.workspaceId),
      userId
    );
    if (
      !membership ||
      membership.status !== 'active' ||
      !hasPermission(membership.role, PERMISSIONS.PAYMENTS_READ)
    ) {
      throw ApiError.forbidden('You do not have access to this receipt');
    }

    return serializeReceipt(receipt);
  };

  const getGuestAttemptReceipt = async ({ attemptId }) => {
    const receipt = await receiptRepository.findByAttemptId(attemptId);
    if (!receipt) {
      throw ApiError.notFound('Receipt not found for this payment attempt');
    }
    return serializeGuestReceipt(receipt);
  };

  return {
    ensureReceiptForTransaction,
    listReceipts,
    getReceipt,
    getGuestAttemptReceipt,
  };
};
