import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['personal', 'business'],
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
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
    defaultCurrency: {
      type: String,
      enum: ['ETB'],
      default: 'ETB',
      uppercase: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

accountSchema.index(
  { ownerUserId: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: { type: 'personal' },
  }
);
accountSchema.index({ workspaceId: 1, status: 1 });

export const serializeAccount = (account) => {
  if (!account) {
    return null;
  }

  return {
    id: String(account._id ?? account.id),
    type: account.type,
    name: account.name,
    ownerUserId: account.ownerUserId ? String(account.ownerUserId) : null,
    workspaceId: account.workspaceId ? String(account.workspaceId) : null,
    defaultCurrency: account.defaultCurrency,
    description: account.description ?? '',
    status: account.status,
    createdAt: account.createdAt ?? null,
    updatedAt: account.updatedAt ?? null,
  };
};

const Account =
  mongoose.models.Account || mongoose.model('Account', accountSchema);

export default Account;
