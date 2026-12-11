import ApiError from '../../utils/ApiError.js';
import defaultLogger from '../../utils/logger.js';
import { PERMISSIONS, hasPermission } from '../memberships/permissions.js';
import AuditLog, { serializeAuditLog } from './audit-log.model.js';

const SENSITIVE_KEY_PATTERN =
  /pass(word|code)?|pin|secret|token|jwt|auth(orization)?|cookie|api[-_]?key|private[-_]?key|credential/i;

const sanitizeMetadata = (value, depth = 0) => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (depth >= 4) {
    return '[MaxDepth]';
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMetadata(item, depth + 1));
  }

  const out = {};
  for (const [key, entry] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = sanitizeMetadata(entry, depth + 1);
    }
  }
  return out;
};

export const createAuditLogRepository = () => ({
  async create(data) {
    const doc = await AuditLog.create(data);
    return doc.toObject();
  },

  async listByScope({
    workspaceId,
    accountId,
    actorUserId,
    action,
    limit = 50,
  }) {
    const filter = {};
    if (workspaceId) {
      filter.workspaceId = workspaceId;
    } else if (actorUserId) {
      filter.actorUserId = actorUserId;
    }

    if (accountId) {
      filter.accountId = accountId;
    }
    if (action) {
      filter.action = action;
    }

    return AuditLog.find(filter)
      .sort({ occurredAt: -1 })
      .limit(limit)
      .lean();
  },
});

export const createAuditService = ({
  auditLogRepository = createAuditLogRepository(),
  accountRepository,
  membershipRepository,
  logger = defaultLogger,
}) => {
  const recordEvent = async ({
    action,
    actorType = 'user',
    actorUserId = null,
    workspaceId = null,
    accountId = null,
    resourceType,
    resourceId = null,
    requestId = null,
    ipAddress = null,
    metadata = {},
  }) => {
    try {
      const created = await auditLogRepository.create({
        action,
        actorType,
        actorUserId: actorUserId ? String(actorUserId) : null,
        workspaceId: workspaceId ? String(workspaceId) : null,
        accountId: accountId ? String(accountId) : null,
        resourceType,
        resourceId: resourceId ? String(resourceId) : null,
        requestId,
        ipAddress,
        metadata: sanitizeMetadata(metadata),
        occurredAt: new Date(),
      });

      return serializeAuditLog(created);
    } catch (error) {
      logger.error('Failed to persist audit log entry', {
        action,
        resourceType,
        error,
      });
      return null;
    }
  };

  const listEvents = async ({
    userId,
    workspaceId,
    accountId,
    action,
    limit = 50,
  }) => {
    if (workspaceId) {
      const membership = await membershipRepository.findByWorkspaceAndUser(
        workspaceId,
        userId
      );
      if (
        !membership ||
        membership.status !== 'active' ||
        (!hasPermission(membership.role, PERMISSIONS.MEMBERS_MANAGE) &&
          !hasPermission(membership.role, PERMISSIONS.RECONCILIATION_MANAGE))
      ) {
        throw ApiError.forbidden(
          'Insufficient workspace permissions to view audit logs'
        );
      }

      const items = await auditLogRepository.listByScope({
        workspaceId,
        accountId,
        action,
        limit,
      });
      return items.map(serializeAuditLog);
    }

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
        const items = await auditLogRepository.listByScope({
          accountId,
          actorUserId: userId,
          action,
          limit,
        });
        return items.map(serializeAuditLog);
      }

      const membership = await membershipRepository.findByWorkspaceAndUser(
        String(account.workspaceId),
        userId
      );
      if (
        !membership ||
        membership.status !== 'active' ||
        (!hasPermission(membership.role, PERMISSIONS.MEMBERS_MANAGE) &&
          !hasPermission(membership.role, PERMISSIONS.RECONCILIATION_MANAGE))
      ) {
        throw ApiError.forbidden(
          'Insufficient workspace permissions to view audit logs'
        );
      }

      const items = await auditLogRepository.listByScope({
        workspaceId: String(account.workspaceId),
        accountId,
        action,
        limit,
      });
      return items.map(serializeAuditLog);
    }

    const items = await auditLogRepository.listByScope({
      actorUserId: userId,
      action,
      limit,
    });
    return items.map(serializeAuditLog);
  };

  return {
    recordEvent,
    listEvents,
  };
};
