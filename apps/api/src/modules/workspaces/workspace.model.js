import mongoose from 'mongoose';

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    category: {
      type: String,
      enum: ['merchant', 'organization', 'care_fund', 'iqub', 'other'],
      default: 'merchant',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    defaultCurrency: {
      type: String,
      enum: ['ETB'],
      default: 'ETB',
      uppercase: true,
    },
    status: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
    },
    createdByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

workspaceSchema.index({ createdByUserId: 1 });

export const serializeWorkspace = (workspace) => {
  if (!workspace) {
    return null;
  }

  return {
    id: String(workspace._id ?? workspace.id),
    name: workspace.name,
    slug: workspace.slug,
    category: workspace.category,
    description: workspace.description ?? '',
    defaultCurrency: workspace.defaultCurrency,
    status: workspace.status,
    createdByUserId: String(workspace.createdByUserId),
    createdAt: workspace.createdAt ?? null,
    updatedAt: workspace.updatedAt ?? null,
  };
};

const Workspace =
  mongoose.models.Workspace || mongoose.model('Workspace', workspaceSchema);

export default Workspace;
