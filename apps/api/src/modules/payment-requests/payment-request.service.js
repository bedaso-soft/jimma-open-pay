import crypto from 'node:crypto';
import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import defaultLogger from '../../utils/logger.js';
import { assertSupportedCurrency, assertValidMinorAmount } from '../../utils/money.js';
import { PERMISSIONS, hasPermission } from '../memberships/permissions.js';
import PaymentRequest, {
  computeEffectiveRequestStatus,
  serializePaymentRequest,
} from './payment-request.model.js';

const generatePublicCode = () =>
  `jop_${crypto.randomBytes(6).toString('base64url')}`;

export const createPaymentRequestRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await PaymentRequest.create(data);
    return doc.toObject();
  },

  async findById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return PaymentRequest.findById(id).lean();
  },

  async findByPublicCode(publicCode) {
    return PaymentRequest.findOne({ publicCode: publicCode.trim() }).lean();
  },

  async listByScope({
    accountId,
    ownerUserId,
    workspaceIds = [],
    mode,
    purpose,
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

    if (mode) {
      filter.mode = mode;
    }
    if (purpose) {
      filter.purpose = purpose;
    }

    return PaymentRequest.find(filter).sort({ createdAt: -1 }).lean();
  },

  async updateById(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return PaymentRequest.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).lean();
  },

  async recordVerifiedPayment(id, { amountMinor, markCompleted }) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    const update = {
      $inc: {
        collectedAmountMinor: amountMinor,
        successfulPaymentCount: 1,
      },
    };
    if (markCompleted) {
      update.$set = { status: 'completed' };
    }
    return PaymentRequest.findByIdAndUpdate(id, update, { new: true }).lean();
  },
});

export const createPaymentRequestService = ({
  env,
  paymentRequestRepository = createPaymentRequestRepository(),
  accountRepository,
  workspaceRepository,
  membershipRepository,
  providerConnectionRepository,
  logger = defaultLogger,
}) => {
  const clientBaseUrl = env.ALLOWED_ORIGINS?.[0] || 'http://localhost:5173';

  const assertAccountPermission = async ({
    accountId,
    userId,
    requiredWorkspacePermission,
  }) => {
    if (!accountRepository.isValidId(accountId)) {
      throw ApiError.badRequest('Invalid account identifier');
    }

    const account = await accountRepository.findById(accountId);
    if (!account) {
      throw ApiError.notFound('Account not found');
    }

    if (account.status !== 'active') {
      throw ApiError.badRequest('Account is not active');
    }

    if (account.type === 'personal') {
      if (String(account.ownerUserId) !== String(userId)) {
        throw ApiError.forbidden('You do not have access to this account');
      }
      return { account, ownerType: 'user', workspace: null };
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      String(account.workspaceId),
      userId
    );
    if (!membership || membership.status !== 'active') {
      throw ApiError.forbidden('You do not have access to this account');
    }

    if (
      requiredWorkspacePermission &&
      !hasPermission(membership.role, requiredWorkspacePermission)
    ) {
      throw ApiError.forbidden(
        'Insufficient workspace permissions for this payment request action'
      );
    }

    const workspace = await workspaceRepository.findById(
      String(account.workspaceId)
    );
    if (!workspace || workspace.status !== 'active') {
      throw ApiError.forbidden('Workspace is unavailable');
    }

    return { account, ownerType: 'workspace', workspace };
  };

  const assertRequestAccess = async ({
    requestId,
    userId,
    requiredWorkspacePermission,
  }) => {
    if (!paymentRequestRepository.isValidId(requestId)) {
      throw ApiError.badRequest('Invalid payment request identifier');
    }

    const request = await paymentRequestRepository.findById(requestId);
    if (!request) {
      throw ApiError.notFound('Payment request not found');
    }

    if (request.ownerType === 'user') {
      if (String(request.ownerUserId) !== String(userId)) {
        throw ApiError.forbidden('You do not have access to this payment request');
      }
      return request;
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      String(request.workspaceId),
      userId
    );
    if (!membership || membership.status !== 'active') {
      throw ApiError.forbidden('You do not have access to this payment request');
    }

    if (
      requiredWorkspacePermission &&
      !hasPermission(membership.role, requiredWorkspacePermission)
    ) {
      throw ApiError.forbidden(
        'Insufficient workspace permissions for this payment request action'
      );
    }

    return request;
  };

  const createPaymentRequest = async ({
    userId,
    userFullName,
    accountId,
    mode,
    purpose = 'checkout',
    title,
    description = '',
    currency = 'ETB',
    amountMinor = null,
    targetAmountMinor = null,
    allowMultiplePayments,
    allowedConnectionIds = [],
    expiresAt = null,
  }) => {
    const normalizedCurrency = assertSupportedCurrency(currency);

    if (amountMinor !== null && amountMinor !== undefined) {
      assertValidMinorAmount(amountMinor);
    }
    if (targetAmountMinor !== null && targetAmountMinor !== undefined) {
      assertValidMinorAmount(targetAmountMinor);
    }

    let parsedExpiresAt = null;
    if (expiresAt) {
      parsedExpiresAt = new Date(expiresAt);
      if (Number.isNaN(parsedExpiresAt.getTime()) || parsedExpiresAt <= new Date()) {
        throw ApiError.badRequest('expiresAt must be a valid future timestamp');
      }
    }

    const { account, ownerType, workspace } = await assertAccountPermission({
      accountId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PAYMENTS_COLLECT,
    });

    const activeAccountConnections = await providerConnectionRepository.listByScope({
      accountId: String(account._id ?? account.id),
    });
    const activeConnectionMap = new Map(
      activeAccountConnections
        .filter((item) => item.status === 'active')
        .map((item) => [String(item._id ?? item.id), item])
    );

    if (activeConnectionMap.size === 0) {
      throw ApiError.badRequest(
        'Connect at least one active payment provider to this account before creating a payment request'
      );
    }

    let resolvedAllowedIds = [];
    if (allowedConnectionIds.length > 0) {
      for (const connId of allowedConnectionIds) {
        if (!activeConnectionMap.has(connId)) {
          throw ApiError.badRequest(
            `Provider connection "${connId}" is not active on the selected account`
          );
        }
      }
      resolvedAllowedIds = [...new Set(allowedConnectionIds)];
    }

    const effectiveAllowMultiple =
      allowMultiplePayments !== undefined
        ? allowMultiplePayments
        : mode === 'static' || purpose === 'care_fund' || purpose === 'iqub_pot';

    const receiverDisplayName =
      ownerType === 'workspace'
        ? workspace.name
        : userFullName || account.name;

    const created = await paymentRequestRepository.create({
      publicCode: generatePublicCode(),
      mode,
      purpose,
      ownerType,
      ownerUserId: ownerType === 'user' ? String(account.ownerUserId) : null,
      workspaceId:
        ownerType === 'workspace' ? String(account.workspaceId) : null,
      accountId: String(account._id ?? account.id),
      createdByUserId: userId,
      title: title.trim(),
      description,
      receiverDisplayName,
      currency: normalizedCurrency,
      amountMinor: mode === 'static' ? null : amountMinor ?? null,
      targetAmountMinor: targetAmountMinor ?? null,
      allowMultiplePayments: effectiveAllowMultiple,
      allowedConnectionIds: resolvedAllowedIds,
      expiresAt: parsedExpiresAt,
      status: 'active',
    });

    logger.info('Payment request created', {
      requestIdRef: String(created._id ?? created.id),
      mode,
      purpose,
      accountId: String(account._id ?? account.id),
      userId: String(userId),
    });

    return serializePaymentRequest(created, { clientBaseUrl });
  };

  const listPaymentRequests = async ({
    userId,
    accountId,
    workspaceId,
    mode,
    purpose,
    status,
  }) => {
    let items;

    if (accountId) {
      await assertAccountPermission({
        accountId,
        userId,
        requiredWorkspacePermission: PERMISSIONS.PAYMENTS_READ,
      });
      items = await paymentRequestRepository.listByScope({
        accountId,
        mode,
        purpose,
      });
    } else if (workspaceId) {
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
          'You do not have permission to view payment requests in this workspace'
        );
      }
      items = await paymentRequestRepository.listByScope({
        workspaceIds: [workspaceId],
        mode,
        purpose,
      });
    } else {
      const memberships = await membershipRepository.listActiveByUser(userId);
      const readableWorkspaceIds = memberships
        .filter((item) => hasPermission(item.role, PERMISSIONS.PAYMENTS_READ))
        .map((item) => String(item.workspaceId));

      items = await paymentRequestRepository.listByScope({
        ownerUserId: userId,
        workspaceIds: readableWorkspaceIds,
        mode,
        purpose,
      });
    }

    const serialized = items.map((item) =>
      serializePaymentRequest(item, { clientBaseUrl })
    );

    if (status) {
      return serialized.filter((item) => item.status === status);
    }

    return serialized;
  };

  const getPaymentRequest = async ({ requestId, userId }) => {
    const request = await assertRequestAccess({
      requestId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PAYMENTS_READ,
    });

    return serializePaymentRequest(request, { clientBaseUrl });
  };

  const updatePaymentRequest = async ({ requestId, userId, updates }) => {
    const request = await assertRequestAccess({
      requestId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PAYMENTS_COLLECT,
    });

    const currentEffectiveStatus = computeEffectiveRequestStatus(request);
    if (
      updates.status &&
      ['completed', 'expired'].includes(currentEffectiveStatus)
    ) {
      throw ApiError.conflict(
        `Cannot update status of a ${currentEffectiveStatus} payment request`
      );
    }

    const patch = {};
    if (updates.title !== undefined) {
      patch.title = updates.title.trim();
    }
    if (updates.description !== undefined) {
      patch.description = updates.description;
    }
    if (updates.status !== undefined) {
      patch.status = updates.status;
    }
    if (updates.expiresAt !== undefined) {
      if (updates.expiresAt === null) {
        patch.expiresAt = null;
      } else {
        const parsed = new Date(updates.expiresAt);
        if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) {
          throw ApiError.badRequest('expiresAt must be a valid future timestamp');
        }
        patch.expiresAt = parsed;
      }
    }

    const updated = await paymentRequestRepository.updateById(requestId, patch);
    return serializePaymentRequest(updated, { clientBaseUrl });
  };

  return {
    assertRequestAccess,
    createPaymentRequest,
    listPaymentRequests,
    getPaymentRequest,
    updatePaymentRequest,
  };
};
