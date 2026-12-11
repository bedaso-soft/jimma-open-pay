import crypto from 'node:crypto';

const newId = () => crypto.randomBytes(12).toString('hex');
const isHexId = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);

export const createInMemoryRepositories = () => {
  const users = new Map();
  const refreshTokens = new Map();
  const workspaces = new Map();
  const memberships = new Map();
  const accounts = new Map();
  const providerConnections = new Map();
  const paymentRequests = new Map();
  const paymentAttempts = new Map();
  const transactions = new Map();
  const receipts = new Map();
  const webhookEvents = new Map();
  const reconciliationRuns = new Map();
  const auditLogs = [];

  const userRepository = {
    async findById(id, { includePassword = false } = {}) {
      const user = users.get(String(id));
      if (!user) {
        return null;
      }
      const copy = { ...user };
      if (!includePassword) {
        delete copy.passwordHash;
      }
      return copy;
    },

    async findByEmail(email, { includePassword = false } = {}) {
      const normalized = email.toLowerCase().trim();
      for (const user of users.values()) {
        if (user.email === normalized) {
          const copy = { ...user };
          if (!includePassword) {
            delete copy.passwordHash;
          }
          return copy;
        }
      }
      return null;
    },

    async findByPhone(phone) {
      if (!phone) {
        return null;
      }
      for (const user of users.values()) {
        if (user.phone === phone.trim()) {
          const copy = { ...user };
          delete copy.passwordHash;
          return copy;
        }
      }
      return null;
    },

    async create(data) {
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        fullName: data.fullName,
        email: data.email.toLowerCase().trim(),
        phone: data.phone ?? null,
        passwordHash: data.passwordHash,
        status: data.status ?? 'active',
        emailVerified: Boolean(data.emailVerified),
        lastLoginAt: data.lastLoginAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      users.set(_id, record);
      return { ...record };
    },

    async updateById(id, updates) {
      const existing = users.get(String(id));
      if (!existing) {
        return null;
      }
      const updated = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
      };
      users.set(String(id), updated);
      const copy = { ...updated };
      delete copy.passwordHash;
      return copy;
    },

    async findManyByIds(ids) {
      const result = [];
      for (const id of ids) {
        const user = users.get(String(id));
        if (user) {
          const copy = { ...user };
          delete copy.passwordHash;
          result.push(copy);
        }
      }
      return result;
    },

    async deleteById(id) {
      users.delete(String(id));
    },
  };

  const refreshTokenRepository = {
    async create(data) {
      const _id = newId();
      const record = {
        _id,
        ...data,
        userId: String(data.userId),
        revokedAt: data.revokedAt ?? null,
        revokedReason: data.revokedReason ?? null,
        replacedByTokenId: data.replacedByTokenId ?? null,
      };
      refreshTokens.set(record.tokenId, record);
      return { ...record };
    },

    async findByTokenHash(tokenHash) {
      for (const token of refreshTokens.values()) {
        if (token.tokenHash === tokenHash) {
          return { ...token };
        }
      }
      return null;
    },

    async markRotated(tokenId, { replacedByTokenId }) {
      const existing = refreshTokens.get(tokenId);
      if (!existing || existing.revokedAt) {
        return null;
      }
      existing.revokedAt = new Date();
      existing.revokedReason = 'rotated';
      existing.replacedByTokenId = replacedByTokenId;
      return { ...existing };
    },

    async revokeFamily(familyId, reason) {
      for (const token of refreshTokens.values()) {
        if (token.familyId === familyId && !token.revokedAt) {
          token.revokedAt = new Date();
          token.revokedReason = reason;
        }
      }
    },

    async revokeAllForUser(userId, reason) {
      for (const token of refreshTokens.values()) {
        if (token.userId === String(userId) && !token.revokedAt) {
          token.revokedAt = new Date();
          token.revokedReason = reason;
        }
      }
    },
  };

  const workspaceRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        ...data,
        slug: data.slug.toLowerCase().trim(),
        description: data.description ?? '',
        defaultCurrency: data.defaultCurrency ?? 'ETB',
        status: data.status ?? 'active',
        createdByUserId: String(data.createdByUserId),
        createdAt: now,
        updatedAt: now,
      };
      workspaces.set(_id, record);
      return { ...record };
    },

    async findById(id) {
      const item = workspaces.get(String(id));
      return item ? { ...item } : null;
    },

    async findBySlug(slug) {
      const normalized = slug.toLowerCase().trim();
      for (const item of workspaces.values()) {
        if (item.slug === normalized) {
          return { ...item };
        }
      }
      return null;
    },

    async findManyByIds(ids) {
      return ids
        .map((id) => workspaces.get(String(id)))
        .filter(Boolean)
        .map((item) => ({ ...item }));
    },

    async updateById(id, updates) {
      const existing = workspaces.get(String(id));
      if (!existing) {
        return null;
      }
      const updated = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
      };
      workspaces.set(String(id), updated);
      return { ...updated };
    },

    async deleteById(id) {
      workspaces.delete(String(id));
    },
  };

  const membershipRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        workspaceId: String(data.workspaceId),
        userId: String(data.userId),
        role: data.role,
        status: data.status ?? 'active',
        invitedByUserId: data.invitedByUserId
          ? String(data.invitedByUserId)
          : null,
        createdAt: now,
        updatedAt: now,
      };
      memberships.set(_id, record);
      return { ...record };
    },

    async findById(id) {
      const item = memberships.get(String(id));
      return item ? { ...item } : null;
    },

    async findByWorkspaceAndUser(workspaceId, userId) {
      for (const item of memberships.values()) {
        if (
          item.workspaceId === String(workspaceId) &&
          item.userId === String(userId)
        ) {
          return { ...item };
        }
      }
      return null;
    },

    async listActiveByWorkspace(workspaceId) {
      return [...memberships.values()]
        .filter(
          (item) =>
            item.workspaceId === String(workspaceId) && item.status === 'active'
        )
        .map((item) => ({ ...item }));
    },

    async listActiveByUser(userId) {
      return [...memberships.values()]
        .filter(
          (item) => item.userId === String(userId) && item.status === 'active'
        )
        .map((item) => ({ ...item }));
    },

    async countActiveOwners(workspaceId) {
      return [...memberships.values()].filter(
        (item) =>
          item.workspaceId === String(workspaceId) &&
          item.role === 'owner' &&
          item.status === 'active'
      ).length;
    },

    async updateById(id, updates) {
      const existing = memberships.get(String(id));
      if (!existing) {
        return null;
      }
      const updated = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
      };
      memberships.set(String(id), updated);
      return { ...updated };
    },
  };

  const accountRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        type: data.type,
        name: data.name,
        ownerUserId: data.ownerUserId ? String(data.ownerUserId) : null,
        workspaceId: data.workspaceId ? String(data.workspaceId) : null,
        defaultCurrency: data.defaultCurrency ?? 'ETB',
        description: data.description ?? '',
        status: data.status ?? 'active',
        createdAt: now,
        updatedAt: now,
      };
      accounts.set(_id, record);
      return { ...record };
    },

    async findById(id) {
      const item = accounts.get(String(id));
      return item ? { ...item } : null;
    },

    async findPersonalByUserId(userId) {
      for (const item of accounts.values()) {
        if (
          item.type === 'personal' &&
          item.ownerUserId === String(userId)
        ) {
          return { ...item };
        }
      }
      return null;
    },

    async listByWorkspaceId(workspaceId) {
      return [...accounts.values()]
        .filter(
          (item) =>
            item.type === 'business' &&
            item.workspaceId === String(workspaceId)
        )
        .map((item) => ({ ...item }));
    },

    async listByWorkspaceIds(workspaceIds) {
      const set = new Set(workspaceIds.map(String));
      return [...accounts.values()]
        .filter((item) => item.type === 'business' && set.has(item.workspaceId))
        .map((item) => ({ ...item }));
    },

    async updateById(id, updates) {
      const existing = accounts.get(String(id));
      if (!existing) {
        return null;
      }
      const updated = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
      };
      accounts.set(String(id), updated);
      return { ...updated };
    },
  };

  const providerConnectionRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        providerCode: data.providerCode,
        accountId: String(data.accountId),
        ownerType: data.ownerType,
        ownerUserId: data.ownerUserId ? String(data.ownerUserId) : null,
        workspaceId: data.workspaceId ? String(data.workspaceId) : null,
        createdByUserId: String(data.createdByUserId),
        label: data.label,
        isSimulated: Boolean(data.isSimulated),
        status: data.status ?? 'active',
        config: data.config ?? {},
        encryptedCredentials: data.encryptedCredentials ?? null,
        credentialKeys: [...(data.credentialKeys ?? [])],
        lastVerifiedAt: data.lastVerifiedAt ?? null,
        lastVerificationStatus: data.lastVerificationStatus ?? 'unverified',
        createdAt: now,
        updatedAt: now,
      };
      providerConnections.set(_id, record);
      return { ...record };
    },

    async findById(id, { includeCredentials = false } = {}) {
      const item = providerConnections.get(String(id));
      if (!item) {
        return null;
      }
      const copy = { ...item };
      if (!includeCredentials) {
        delete copy.encryptedCredentials;
      }
      return copy;
    },

    async listByScope({ accountId, ownerUserId, workspaceIds = [] }) {
      const workspaceSet = new Set(workspaceIds.map(String));
      return [...providerConnections.values()]
        .filter((item) => {
          if (item.status === 'archived') {
            return false;
          }
          if (accountId) {
            return item.accountId === String(accountId);
          }
          if (workspaceSet.size > 0 && ownerUserId) {
            return (
              (item.ownerType === 'user' &&
                item.ownerUserId === String(ownerUserId)) ||
              (item.ownerType === 'workspace' &&
                workspaceSet.has(item.workspaceId))
            );
          }
          if (workspaceSet.size > 0) {
            return (
              item.ownerType === 'workspace' &&
              workspaceSet.has(item.workspaceId)
            );
          }
          if (ownerUserId) {
            return (
              item.ownerType === 'user' &&
              item.ownerUserId === String(ownerUserId)
            );
          }
          return true;
        })
        .map((item) => {
          const copy = { ...item };
          delete copy.encryptedCredentials;
          return copy;
        });
    },

    async updateById(id, updates) {
      const existing = providerConnections.get(String(id));
      if (!existing) {
        return null;
      }
      const updated = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
      };
      providerConnections.set(String(id), updated);
      const copy = { ...updated };
      delete copy.encryptedCredentials;
      return copy;
    },
  };

  const paymentRequestRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        ...data,
        accountId: String(data.accountId),
        ownerUserId: data.ownerUserId ? String(data.ownerUserId) : null,
        workspaceId: data.workspaceId ? String(data.workspaceId) : null,
        createdByUserId: String(data.createdByUserId),
        allowedConnectionIds: (data.allowedConnectionIds ?? []).map(String),
        collectedAmountMinor: data.collectedAmountMinor ?? 0,
        successfulPaymentCount: data.successfulPaymentCount ?? 0,
        createdAt: now,
        updatedAt: now,
      };
      paymentRequests.set(_id, record);
      return { ...record };
    },

    async findById(id) {
      const item = paymentRequests.get(String(id));
      return item ? { ...item } : null;
    },

    async findByPublicCode(publicCode) {
      for (const item of paymentRequests.values()) {
        if (item.publicCode === publicCode.trim()) {
          return { ...item };
        }
      }
      return null;
    },

    async listByScope({
      accountId,
      ownerUserId,
      workspaceIds = [],
      mode,
      purpose,
    }) {
      const workspaceSet = new Set(workspaceIds.map(String));
      return [...paymentRequests.values()]
        .filter((item) => {
          if (accountId && item.accountId !== String(accountId)) {
            return false;
          }
          if (!accountId) {
            const matchUser =
              ownerUserId &&
              item.ownerType === 'user' &&
              item.ownerUserId === String(ownerUserId);
            const matchWorkspace =
              item.ownerType === 'workspace' &&
              workspaceSet.has(item.workspaceId);
            if (!matchUser && !matchWorkspace) {
              return false;
            }
          }
          if (mode && item.mode !== mode) {
            return false;
          }
          if (purpose && item.purpose !== purpose) {
            return false;
          }
          return true;
        })
        .map((item) => ({ ...item }));
    },

    async updateById(id, updates) {
      const existing = paymentRequests.get(String(id));
      if (!existing) {
        return null;
      }
      const updated = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
      };
      paymentRequests.set(String(id), updated);
      return { ...updated };
    },

    async recordVerifiedPayment(id, { amountMinor, markCompleted }) {
      const existing = paymentRequests.get(String(id));
      if (!existing) {
        return null;
      }
      existing.collectedAmountMinor =
        (existing.collectedAmountMinor ?? 0) + amountMinor;
      existing.successfulPaymentCount =
        (existing.successfulPaymentCount ?? 0) + 1;
      if (markCompleted) {
        existing.status = 'completed';
      }
      existing.updatedAt = new Date();
      return { ...existing };
    },
  };

  const paymentAttemptRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        ...data,
        paymentRequestId: String(data.paymentRequestId),
        accountId: String(data.accountId),
        workspaceId: data.workspaceId ? String(data.workspaceId) : null,
        connectionId: String(data.connectionId),
        verifiedAt: data.verifiedAt ?? null,
        verifiedAmountMinor: data.verifiedAmountMinor ?? null,
        verifiedCurrency: data.verifiedCurrency ?? null,
        verificationSource: data.verificationSource ?? null,
        failureReason: data.failureReason ?? null,
        createdAt: now,
        updatedAt: now,
      };
      paymentAttempts.set(_id, record);
      return { ...record };
    },

    async findById(id, { includeGuestTokenHash = false } = {}) {
      const item = paymentAttempts.get(String(id));
      if (!item) {
        return null;
      }
      const copy = { ...item };
      if (!includeGuestTokenHash) {
        delete copy.guestTokenHash;
      }
      return copy;
    },

    async findByRequestAndIdempotencyKey(paymentRequestId, idempotencyKey) {
      for (const item of paymentAttempts.values()) {
        if (
          item.paymentRequestId === String(paymentRequestId) &&
          item.idempotencyKey === idempotencyKey
        ) {
          const copy = { ...item };
          delete copy.guestTokenHash;
          return copy;
        }
      }
      return null;
    },

    async listByRequestId(paymentRequestId) {
      return [...paymentAttempts.values()]
        .filter((item) => item.paymentRequestId === String(paymentRequestId))
        .map((item) => {
          const copy = { ...item };
          delete copy.guestTokenHash;
          return copy;
        });
    },

    async findByProviderReference(providerCode, providerReference) {
      for (const item of paymentAttempts.values()) {
        if (
          item.providerCode === providerCode.toLowerCase() &&
          item.providerReference === providerReference
        ) {
          const copy = { ...item };
          delete copy.guestTokenHash;
          return copy;
        }
      }
      return null;
    },

    async listByAccount(accountId, { providerCode } = {}) {
      return [...paymentAttempts.values()]
        .filter((item) => {
          if (item.accountId !== String(accountId)) {
            return false;
          }
          if (providerCode && item.providerCode !== providerCode.toLowerCase()) {
            return false;
          }
          return true;
        })
        .map((item) => {
          const copy = { ...item };
          delete copy.guestTokenHash;
          return copy;
        });
    },

    async transitionPendingToSucceeded(
      id,
      { verifiedAt, verifiedAmountMinor, verifiedCurrency, verificationSource }
    ) {
      const existing = paymentAttempts.get(String(id));
      if (!existing || !['initiated', 'pending'].includes(existing.status)) {
        return null;
      }
      existing.status = 'succeeded';
      existing.verifiedAt = verifiedAt;
      existing.verifiedAmountMinor = verifiedAmountMinor;
      existing.verifiedCurrency = verifiedCurrency;
      existing.verificationSource = verificationSource;
      existing.failureReason = null;
      existing.updatedAt = new Date();
      const copy = { ...existing };
      delete copy.guestTokenHash;
      return copy;
    },

    async transitionPendingToFailed(id, { failureReason, verificationSource }) {
      const existing = paymentAttempts.get(String(id));
      if (!existing || !['initiated', 'pending'].includes(existing.status)) {
        return null;
      }
      existing.status = 'failed';
      existing.failureReason = failureReason;
      existing.verificationSource = verificationSource;
      existing.updatedAt = new Date();
      const copy = { ...existing };
      delete copy.guestTokenHash;
      return copy;
    },
  };

  const transactionRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      for (const existing of transactions.values()) {
        if (existing.paymentAttemptId === String(data.paymentAttemptId)) {
          const err = new Error('Duplicate paymentAttemptId');
          err.code = 11000;
          throw err;
        }
      }
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        ...data,
        paymentAttemptId: String(data.paymentAttemptId),
        paymentRequestId: String(data.paymentRequestId),
        accountId: String(data.accountId),
        workspaceId: data.workspaceId ? String(data.workspaceId) : null,
        ownerUserId: data.ownerUserId ? String(data.ownerUserId) : null,
        connectionId: String(data.connectionId),
        receiptId: data.receiptId ? String(data.receiptId) : null,
        createdAt: now,
      };
      transactions.set(_id, record);
      return { ...record };
    },

    async findById(id) {
      const item = transactions.get(String(id));
      return item ? { ...item } : null;
    },

    async findByAttemptId(paymentAttemptId) {
      for (const item of transactions.values()) {
        if (item.paymentAttemptId === String(paymentAttemptId)) {
          return { ...item };
        }
      }
      return null;
    },

    async findByProviderReference(providerCode, providerReference) {
      for (const item of transactions.values()) {
        if (
          item.providerCode === providerCode.toLowerCase() &&
          item.providerReference === providerReference
        ) {
          return { ...item };
        }
      }
      return null;
    },

    async attachReceiptId(transactionId, receiptId) {
      const existing = transactions.get(String(transactionId));
      if (!existing) {
        return null;
      }
      existing.receiptId = String(receiptId);
      return { ...existing };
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
      const existing = transactions.get(String(transactionId));
      if (!existing || existing.status !== 'verified') {
        return null;
      }
      const prev = existing.refundedAmountMinor ?? 0;
      if (prev !== expectedPrevRefundedMinor) {
        return null;
      }
      existing.refundedAmountMinor = nextRefundedAmountMinor;
      existing.status = nextStatus;
      existing.refunds = [...(existing.refunds ?? []), refundEntry];
      return { ...existing };
    },

    async listByScope({
      accountId,
      ownerUserId,
      workspaceIds = [],
      providerCode,
      status,
      isSimulated,
    }) {
      const workspaceSet = new Set(workspaceIds.map(String));
      return [...transactions.values()]
        .filter((item) => {
          if (accountId && item.accountId !== String(accountId)) {
            return false;
          }
          if (!accountId) {
            const matchUser =
              ownerUserId &&
              item.ownerType === 'user' &&
              item.ownerUserId === String(ownerUserId);
            const matchWorkspace =
              item.ownerType === 'workspace' &&
              workspaceSet.has(item.workspaceId);
            if (!matchUser && !matchWorkspace) {
              return false;
            }
          }
          if (providerCode && item.providerCode !== providerCode) {
            return false;
          }
          if (status && item.status !== status) {
            return false;
          }
          if (
            typeof isSimulated === 'boolean' &&
            Boolean(item.isSimulated) !== isSimulated
          ) {
            return false;
          }
          return true;
        })
        .map((item) => ({ ...item }));
    },
  };

  const receiptRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      const _id = newId();
      const record = {
        _id,
        ...data,
        transactionId: String(data.transactionId),
        paymentAttemptId: String(data.paymentAttemptId),
        paymentRequestId: String(data.paymentRequestId),
        accountId: String(data.accountId),
        workspaceId: data.workspaceId ? String(data.workspaceId) : null,
        ownerUserId: data.ownerUserId ? String(data.ownerUserId) : null,
      };
      receipts.set(_id, record);
      return { ...record };
    },

    async findById(id) {
      const item = receipts.get(String(id));
      return item ? { ...item } : null;
    },

    async findByTransactionId(transactionId) {
      for (const item of receipts.values()) {
        if (item.transactionId === String(transactionId)) {
          return { ...item };
        }
      }
      return null;
    },

    async findByAttemptId(paymentAttemptId) {
      for (const item of receipts.values()) {
        if (item.paymentAttemptId === String(paymentAttemptId)) {
          return { ...item };
        }
      }
      return null;
    },

    async listByScope({ accountId, ownerUserId, workspaceIds = [] }) {
      const workspaceSet = new Set(workspaceIds.map(String));
      return [...receipts.values()]
        .filter((item) => {
          if (accountId && item.accountId !== String(accountId)) {
            return false;
          }
          if (!accountId) {
            const matchUser =
              ownerUserId &&
              item.ownerType === 'user' &&
              item.ownerUserId === String(ownerUserId);
            const matchWorkspace =
              item.ownerType === 'workspace' &&
              workspaceSet.has(item.workspaceId);
            if (!matchUser && !matchWorkspace) {
              return false;
            }
          }
          return true;
        })
        .map((item) => ({ ...item }));
    },
  };

  const webhookEventRepository = {
    async create(data) {
      for (const existing of webhookEvents.values()) {
        if (
          existing.providerCode === data.providerCode.toLowerCase() &&
          existing.eventId === data.eventId
        ) {
          const err = new Error('Duplicate webhook event');
          err.code = 11000;
          throw err;
        }
      }
      const _id = newId();
      const record = {
        _id,
        ...data,
        providerCode: data.providerCode.toLowerCase(),
      };
      webhookEvents.set(_id, record);
      return { ...record };
    },

    async findByProviderAndEventId(providerCode, eventId) {
      for (const item of webhookEvents.values()) {
        if (
          item.providerCode === providerCode.toLowerCase() &&
          item.eventId === eventId
        ) {
          return { ...item };
        }
      }
      return null;
    },

    async updateById(id, updates) {
      const existing = webhookEvents.get(String(id));
      if (!existing) {
        return null;
      }
      const updated = { ...existing, ...updates };
      webhookEvents.set(String(id), updated);
      return { ...updated };
    },

    async listByScope({ accountId, ownerUserId, workspaceIds = [] }) {
      const workspaceSet = new Set(workspaceIds.map(String));
      return [...webhookEvents.values()]
        .filter((item) => {
          if (accountId && item.accountId !== String(accountId)) {
            return false;
          }
          if (!accountId) {
            const matchUser =
              ownerUserId && item.ownerUserId === String(ownerUserId);
            const matchWorkspace =
              item.workspaceId && workspaceSet.has(item.workspaceId);
            if (!matchUser && !matchWorkspace) {
              return false;
            }
          }
          return true;
        })
        .map((item) => ({ ...item }));
    },
  };

  const reconciliationRepository = {
    isValidId(id) {
      return isHexId(id);
    },

    async create(data) {
      const _id = newId();
      const now = new Date();
      const record = {
        _id,
        ...data,
        accountId: String(data.accountId),
        ownerUserId: data.ownerUserId ? String(data.ownerUserId) : null,
        workspaceId: data.workspaceId ? String(data.workspaceId) : null,
        createdByUserId: String(data.createdByUserId),
        items: (data.items ?? []).map((item) => ({ ...item })),
        createdAt: now,
        updatedAt: now,
      };
      reconciliationRuns.set(_id, record);
      return { ...record, items: record.items.map((item) => ({ ...item })) };
    },

    async findById(id) {
      const item = reconciliationRuns.get(String(id));
      return item
        ? { ...item, items: item.items.map((entry) => ({ ...entry })) }
        : null;
    },

    async listByScope({ accountId, ownerUserId, workspaceIds = [] }) {
      const workspaceSet = new Set(workspaceIds.map(String));
      return [...reconciliationRuns.values()]
        .filter((item) => {
          if (accountId && item.accountId !== String(accountId)) {
            return false;
          }
          if (!accountId) {
            const matchUser =
              ownerUserId &&
              item.ownerType === 'user' &&
              item.ownerUserId === String(ownerUserId);
            const matchWorkspace =
              item.ownerType === 'workspace' &&
              workspaceSet.has(item.workspaceId);
            if (!matchUser && !matchWorkspace) {
              return false;
            }
          }
          return true;
        })
        .map((item) => ({
          ...item,
          items: item.items.map((entry) => ({ ...entry })),
        }));
    },

    async updateItemResolution(runId, itemId, resolution, needsInvestigation) {
      const run = reconciliationRuns.get(String(runId));
      if (!run) {
        return null;
      }
      const target = run.items.find((entry) => entry.itemId === itemId);
      if (!target) {
        return null;
      }
      target.resolutionStatus = resolution.resolutionStatus;
      target.resolutionNote = resolution.resolutionNote;
      target.resolvedByUserId = resolution.resolvedByUserId;
      target.resolvedAt = resolution.resolvedAt;
      run.summary = { ...run.summary, needsInvestigation };
      run.updatedAt = new Date();
      return { ...run, items: run.items.map((entry) => ({ ...entry })) };
    },
  };

  const auditLogRepository = {
    async create(data) {
      const record = {
        _id: newId(),
        ...data,
        occurredAt: data.occurredAt ?? new Date(),
      };
      auditLogs.push(record);
      return { ...record };
    },

    async listByScope({
      workspaceId,
      accountId,
      actorUserId,
      action,
      limit = 50,
    }) {
      return auditLogs
        .filter((item) => {
          if (workspaceId && item.workspaceId !== String(workspaceId)) {
            return false;
          }
          if (!workspaceId && actorUserId && item.actorUserId !== String(actorUserId)) {
            return false;
          }
          if (accountId && item.accountId !== String(accountId)) {
            return false;
          }
          if (action && item.action !== action) {
            return false;
          }
          return true;
        })
        .slice()
        .reverse()
        .slice(0, limit)
        .map((item) => ({ ...item }));
    },
  };

  return {
    userRepository,
    refreshTokenRepository,
    workspaceRepository,
    membershipRepository,
    accountRepository,
    providerConnectionRepository,
    paymentRequestRepository,
    paymentAttemptRepository,
    transactionRepository,
    receiptRepository,
    webhookEventRepository,
    reconciliationRepository,
    auditLogRepository,
  };
};
