import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import defaultLogger from '../../utils/logger.js';
import { PERMISSIONS, hasPermission } from '../memberships/permissions.js';
import { assertAdapterCapability } from './adapters/provider-adapter.interface.js';
import ProviderConnection, {
  serializeProviderConnection,
} from './provider-connection.model.js';

const FORBIDDEN_CREDENTIAL_KEY_PATTERN =
  /^(pin|bank[_-]?pin|atm[_-]?pin|wallet[_-]?password|password|passcode)$/i;

const assertNoForbiddenKeys = (obj, pathPrefix) => {
  if (!obj || typeof obj !== 'object') {
    return;
  }

  for (const [key, value] of Object.entries(obj)) {
    if (FORBIDDEN_CREDENTIAL_KEY_PATTERN.test(key)) {
      throw ApiError.badRequest(
        `Forbidden credential field "${pathPrefix}.${key}": do not store bank PINs or wallet passwords`
      );
    }

    if (value && typeof value === 'object' && !Array.isArray(value)) {
      assertNoForbiddenKeys(value, `${pathPrefix}.${key}`);
    }
  }
};

export const createProviderConnectionRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await ProviderConnection.create(data);
    return doc.toObject();
  },

  async findById(id, { includeCredentials = false } = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    const query = ProviderConnection.findById(id);
    if (includeCredentials) {
      query.select('+encryptedCredentials');
    }
    return query.lean();
  },

  async listByScope({ accountId, ownerUserId, workspaceIds = [] }) {
    const filter = { status: { $ne: 'archived' } };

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

    return ProviderConnection.find(filter).sort({ createdAt: -1 }).lean();
  },

  async updateById(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return ProviderConnection.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).lean();
  },
});

export const createProviderService = ({
  env,
  providerRegistry,
  providerConnectionRepository = createProviderConnectionRepository(),
  accountRepository,
  membershipRepository,
  credentialCipher,
  auditService,
  logger = defaultLogger,
}) => {
  const listCatalog = () => ({
    providers: providerRegistry.listCatalog({
      includeSimulated: env.ALLOW_MOCK_PROVIDER,
    }),
  });

  const resolveAccountAccess = async ({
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
      return { account, ownerType: 'user' };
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
        'Insufficient workspace permissions for this provider operation'
      );
    }

    return { account, ownerType: 'workspace', membership };
  };

  const assertConnectionAccess = async ({
    connectionId,
    userId,
    requiredWorkspacePermission,
    includeCredentials = false,
  }) => {
    if (!providerConnectionRepository.isValidId(connectionId)) {
      throw ApiError.badRequest('Invalid provider connection identifier');
    }

    const connection = await providerConnectionRepository.findById(connectionId, {
      includeCredentials,
    });
    if (!connection || connection.status === 'archived') {
      throw ApiError.notFound('Provider connection not found');
    }

    if (connection.ownerType === 'user') {
      if (String(connection.ownerUserId) !== String(userId)) {
        throw ApiError.forbidden('You do not have access to this provider connection');
      }
      return connection;
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      String(connection.workspaceId),
      userId
    );
    if (!membership || membership.status !== 'active') {
      throw ApiError.forbidden('You do not have access to this provider connection');
    }

    if (
      requiredWorkspacePermission &&
      !hasPermission(membership.role, requiredWorkspacePermission)
    ) {
      throw ApiError.forbidden(
        'Insufficient workspace permissions for this provider operation'
      );
    }

    return connection;
  };

  const listConnections = async ({ userId, accountId, workspaceId }) => {
    if (accountId) {
      await resolveAccountAccess({
        accountId,
        userId,
        requiredWorkspacePermission: PERMISSIONS.PROVIDERS_READ,
      });

      const items = await providerConnectionRepository.listByScope({ accountId });
      return items.map(serializeProviderConnection);
    }

    if (workspaceId) {
      const membership = await membershipRepository.findByWorkspaceAndUser(
        workspaceId,
        userId
      );
      if (
        !membership ||
        membership.status !== 'active' ||
        !hasPermission(membership.role, PERMISSIONS.PROVIDERS_READ)
      ) {
        throw ApiError.forbidden(
          'You do not have permission to view providers in this workspace'
        );
      }

      const items = await providerConnectionRepository.listByScope({
        workspaceIds: [workspaceId],
      });
      return items.map(serializeProviderConnection);
    }

    const memberships = await membershipRepository.listActiveByUser(userId);
    const readableWorkspaceIds = memberships
      .filter((item) => hasPermission(item.role, PERMISSIONS.PROVIDERS_READ))
      .map((item) => String(item.workspaceId));

    const items = await providerConnectionRepository.listByScope({
      ownerUserId: userId,
      workspaceIds: readableWorkspaceIds,
    });

    return items.map(serializeProviderConnection);
  };

  const createConnection = async ({
    userId,
    accountId,
    providerCode,
    label,
    config = {},
    credentials = {},
  }) => {
    const adapter = providerRegistry.get(providerCode);
    if (adapter.isSimulated && !env.ALLOW_MOCK_PROVIDER) {
      throw ApiError.forbidden(
        'Simulated mock provider connections are disabled in this environment'
      );
    }

    const { account, ownerType } = await resolveAccountAccess({
      accountId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PROVIDERS_MANAGE,
    });

    assertNoForbiddenKeys(config, 'config');
    assertNoForbiddenKeys(credentials, 'credentials');

    const validated = adapter.validateConnectionConfig({ config, credentials });
    const credentialKeys = Object.keys(validated.credentials || {});
    const encryptedCredentials =
      credentialKeys.length > 0
        ? credentialCipher.encryptJson(validated.credentials)
        : null;

    const created = await providerConnectionRepository.create({
      providerCode: adapter.code,
      accountId: String(account._id ?? account.id),
      ownerType,
      ownerUserId: ownerType === 'user' ? String(account.ownerUserId) : null,
      workspaceId:
        ownerType === 'workspace' ? String(account.workspaceId) : null,
      createdByUserId: userId,
      label: label.trim(),
      isSimulated: adapter.isSimulated,
      status: 'active',
      config: validated.config,
      encryptedCredentials,
      credentialKeys,
      lastVerificationStatus: 'unverified',
    });

    logger.info('Provider connection created', {
      connectionId: String(created._id ?? created.id),
      providerCode: adapter.code,
      accountId: String(account._id ?? account.id),
      ownerType,
      isSimulated: adapter.isSimulated,
      userId: String(userId),
    });

    await auditService?.recordEvent({
      action: 'provider.connection_created',
      actorType: 'user',
      actorUserId: String(userId),
      workspaceId:
        ownerType === 'workspace' ? String(account.workspaceId) : null,
      accountId: String(account._id ?? account.id),
      resourceType: 'provider_connection',
      resourceId: String(created._id ?? created.id),
      metadata: {
        providerCode: adapter.code,
        isSimulated: adapter.isSimulated,
        credentialKeys,
      },
    });

    return serializeProviderConnection(created);
  };

  const getConnection = async ({ connectionId, userId }) => {
    const connection = await assertConnectionAccess({
      connectionId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PROVIDERS_READ,
    });

    const adapter = providerRegistry.get(connection.providerCode);
    return {
      connection: serializeProviderConnection(connection),
      capabilities: { ...adapter.capabilities },
    };
  };

  const updateConnection = async ({ connectionId, userId, updates }) => {
    const connection = await assertConnectionAccess({
      connectionId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PROVIDERS_MANAGE,
      includeCredentials: true,
    });

    const adapter = providerRegistry.get(connection.providerCode);

    if (updates.config) {
      assertNoForbiddenKeys(updates.config, 'config');
    }
    if (updates.credentials) {
      assertNoForbiddenKeys(updates.credentials, 'credentials');
    }

    const existingCredentials = connection.encryptedCredentials
      ? credentialCipher.decryptJson(connection.encryptedCredentials)
      : {};

    const mergedConfig = updates.config
      ? { ...(connection.config ?? {}), ...updates.config }
      : connection.config ?? {};
    const mergedCredentials = updates.credentials
      ? updates.credentials
      : existingCredentials;

    const validated = adapter.validateConnectionConfig({
      config: mergedConfig,
      credentials: mergedCredentials,
    });

    const patch = {
      ...(updates.label !== undefined ? { label: updates.label.trim() } : {}),
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.config !== undefined ? { config: validated.config } : {}),
    };

    if (updates.credentials !== undefined) {
      const credentialKeys = Object.keys(validated.credentials || {});
      patch.credentialKeys = credentialKeys;
      patch.encryptedCredentials =
        credentialKeys.length > 0
          ? credentialCipher.encryptJson(validated.credentials)
          : null;
    }

    const updated = await providerConnectionRepository.updateById(
      connectionId,
      patch
    );

    logger.info('Provider connection updated', {
      connectionId,
      providerCode: connection.providerCode,
      userId: String(userId),
    });

    return serializeProviderConnection(updated);
  };

  const archiveConnection = async ({ connectionId, userId }) => {
    await assertConnectionAccess({
      connectionId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PROVIDERS_MANAGE,
    });

    await providerConnectionRepository.updateById(connectionId, {
      status: 'archived',
    });

    logger.info('Provider connection archived', {
      connectionId,
      userId: String(userId),
    });

    await auditService?.recordEvent({
      action: 'provider.connection_archived',
      actorType: 'user',
      actorUserId: String(userId),
      resourceType: 'provider_connection',
      resourceId: String(connectionId),
    });

    return { archived: true };
  };

  const testConnection = async ({ connectionId, userId }) => {
    const connection = await assertConnectionAccess({
      connectionId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PROVIDERS_MANAGE,
      includeCredentials: true,
    });

    if (connection.status !== 'active') {
      throw ApiError.badRequest(
        `Provider connection is ${connection.status} and cannot be tested`
      );
    }

    const adapter = providerRegistry.get(connection.providerCode);
    const credentials = connection.encryptedCredentials
      ? credentialCipher.decryptJson(connection.encryptedCredentials)
      : {};

    let testResult;
    try {
      testResult = await adapter.testConnection({
        connection: serializeProviderConnection(connection),
        credentials,
      });
    } catch (error) {
      await providerConnectionRepository.updateById(connectionId, {
        lastVerifiedAt: new Date(),
        lastVerificationStatus: 'failed',
      });
      throw error;
    }

    const updated = await providerConnectionRepository.updateById(connectionId, {
      lastVerifiedAt: new Date(),
      lastVerificationStatus: testResult.ok ? 'reachable' : 'failed',
    });

    return {
      connection: serializeProviderConnection(updated),
      testResult,
      capabilities: { ...adapter.capabilities },
    };
  };

  const simulateMockLifecycle = async ({
    connectionId,
    userId,
    action,
    payload,
  }) => {
    if (!env.ALLOW_MOCK_PROVIDER) {
      throw ApiError.forbidden(
        'Mock provider lifecycle simulation is disabled in this environment'
      );
    }

    const connection = await assertConnectionAccess({
      connectionId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PAYMENTS_COLLECT,
    });

    if (connection.providerCode !== 'mock' || !connection.isSimulated) {
      throw ApiError.badRequest(
        'Simulation endpoint may only be used with mock provider connections'
      );
    }

    if (connection.status !== 'active') {
      throw ApiError.badRequest('Provider connection is not active');
    }

    const adapter = providerRegistry.get('mock');
    const serialized = serializeProviderConnection(connection);

    let result;
    if (action === 'initiate') {
      assertAdapterCapability(adapter, 'paymentInitiation');
      if (payload.amountMinor === undefined || !payload.currency) {
        throw ApiError.badRequest(
          'initiate requires integer amountMinor and currency'
        );
      }
      result = await adapter.initiatePayment({
        connection: serialized,
        amountMinor: payload.amountMinor,
        currency: payload.currency,
        reference: payload.reference,
        idempotencyKey: payload.idempotencyKey,
        requestedOutcome: payload.requestedOutcome,
      });
    } else if (action === 'lookup') {
      assertAdapterCapability(adapter, 'statusLookup');
      if (!payload.providerReference) {
        throw ApiError.badRequest('lookup requires providerReference');
      }
      result = await adapter.lookupPaymentStatus({
        connection: serialized,
        providerReference: payload.providerReference,
      });
    } else if (action === 'verify') {
      assertAdapterCapability(adapter, 'paymentVerification');
      if (!payload.providerReference) {
        throw ApiError.badRequest('verify requires providerReference');
      }
      result = await adapter.verifyPayment({
        connection: serialized,
        providerReference: payload.providerReference,
        expectedAmountMinor: payload.expectedAmountMinor,
        expectedCurrency: payload.expectedCurrency,
        forceOutcome: payload.forceOutcome,
      });
    } else if (action === 'balance') {
      assertAdapterCapability(adapter, 'balanceRetrieval');
      result = await adapter.getBalance({ connection: serialized });
    } else if (action === 'refund') {
      assertAdapterCapability(adapter, 'refunds');
      if (!payload.providerReference) {
        throw ApiError.badRequest('refund requires providerReference');
      }
      result = await adapter.refundPayment({
        connection: serialized,
        providerReference: payload.providerReference,
        amountMinor: payload.amountMinor,
      });
    }

    return {
      simulated: true,
      notice:
        'Development mock simulation only — not a real financial transaction or ledger record.',
      action,
      result,
    };
  };

  const discoverOpenPaymentsWallet = async ({ walletAddress }) => {
    const adapter = providerRegistry.get('open_payments');
    if (typeof adapter.discoverWalletAddress !== 'function') {
      throw ApiError.badRequest('Open Payments discovery is not supported');
    }
    const wallet = await adapter.discoverWalletAddress(walletAddress);
    return { wallet };
  };

  return {
    listCatalog,
    listConnections,
    createConnection,
    getConnection,
    updateConnection,
    archiveConnection,
    testConnection,
    simulateMockLifecycle,
    discoverOpenPaymentsWallet,
  };
};
