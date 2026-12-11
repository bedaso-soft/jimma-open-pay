import mongoose from 'mongoose';

const encryptedPayloadSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    iv: { type: String, required: true },
    tag: { type: String, required: true },
    ciphertext: { type: String, required: true },
  },
  { _id: false }
);

const providerConnectionSchema = new mongoose.Schema(
  {
    providerCode: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
    },
    ownerType: {
      type: String,
      enum: ['user', 'workspace'],
      required: true,
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      default: null,
    },
    createdByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    isSimulated: {
      type: Boolean,
      required: true,
      default: false,
    },
    status: {
      type: String,
      enum: ['active', 'disabled', 'archived'],
      default: 'active',
    },
    config: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    encryptedCredentials: {
      type: encryptedPayloadSchema,
      default: null,
      select: false,
    },
    credentialKeys: {
      type: [String],
      default: [],
    },
    lastVerifiedAt: {
      type: Date,
      default: null,
    },
    lastVerificationStatus: {
      type: String,
      enum: ['unverified', 'reachable', 'failed'],
      default: 'unverified',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

providerConnectionSchema.index({ accountId: 1, status: 1 });
providerConnectionSchema.index({ workspaceId: 1, status: 1 });
providerConnectionSchema.index({ ownerUserId: 1, status: 1 });

export const serializeProviderConnection = (connection) => {
  if (!connection) {
    return null;
  }

  const credentialKeys = Array.isArray(connection.credentialKeys)
    ? [...connection.credentialKeys]
    : [];

  return {
    id: String(connection._id ?? connection.id),
    providerCode: connection.providerCode,
    accountId: String(connection.accountId),
    ownerType: connection.ownerType,
    ownerUserId: connection.ownerUserId ? String(connection.ownerUserId) : null,
    workspaceId: connection.workspaceId ? String(connection.workspaceId) : null,
    createdByUserId: String(connection.createdByUserId),
    label: connection.label,
    isSimulated: Boolean(connection.isSimulated),
    status: connection.status,
    config: connection.config ?? {},
    hasCredentials: credentialKeys.length > 0,
    credentialKeys,
    lastVerifiedAt: connection.lastVerifiedAt ?? null,
    lastVerificationStatus: connection.lastVerificationStatus ?? 'unverified',
    createdAt: connection.createdAt ?? null,
    updatedAt: connection.updatedAt ?? null,
  };
};

const ProviderConnection =
  mongoose.models.ProviderConnection ||
  mongoose.model('ProviderConnection', providerConnectionSchema);

export default ProviderConnection;
