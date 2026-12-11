import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    actorType: {
      type: String,
      enum: ['user', 'guest', 'system', 'provider'],
      required: true,
    },
    actorUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      default: null,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      default: null,
    },
    resourceType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    resourceId: {
      type: String,
      default: null,
    },
    requestId: {
      type: String,
      default: null,
    },
    ipAddress: {
      type: String,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    occurredAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

auditLogSchema.index({ workspaceId: 1, occurredAt: -1 });
auditLogSchema.index({ actorUserId: 1, occurredAt: -1 });
auditLogSchema.index({ accountId: 1, occurredAt: -1 });
auditLogSchema.index({ action: 1, occurredAt: -1 });

export const serializeAuditLog = (entry) => {
  if (!entry) {
    return null;
  }

  return {
    id: String(entry._id ?? entry.id),
    action: entry.action,
    actorType: entry.actorType,
    actorUserId: entry.actorUserId ? String(entry.actorUserId) : null,
    workspaceId: entry.workspaceId ? String(entry.workspaceId) : null,
    accountId: entry.accountId ? String(entry.accountId) : null,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId ?? null,
    requestId: entry.requestId ?? null,
    ipAddress: entry.ipAddress ?? null,
    metadata: entry.metadata ?? {},
    occurredAt: entry.occurredAt,
  };
};

const AuditLog =
  mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);

export default AuditLog;
