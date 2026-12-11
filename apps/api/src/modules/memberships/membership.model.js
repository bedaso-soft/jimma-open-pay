import mongoose from 'mongoose';
import { WORKSPACE_ROLES } from './permissions.js';

const membershipSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: WORKSPACE_ROLES,
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'revoked'],
      default: 'active',
    },
    invitedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

membershipSchema.index({ workspaceId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, status: 1 });
membershipSchema.index({ workspaceId: 1, role: 1, status: 1 });

export const serializeMembership = (membership) => {
  if (!membership) {
    return null;
  }

  return {
    id: String(membership._id ?? membership.id),
    workspaceId: String(membership.workspaceId),
    userId: String(membership.userId),
    role: membership.role,
    status: membership.status,
    invitedByUserId: membership.invitedByUserId
      ? String(membership.invitedByUserId)
      : null,
    createdAt: membership.createdAt ?? null,
    updatedAt: membership.updatedAt ?? null,
  };
};

const Membership =
  mongoose.models.Membership ||
  mongoose.model('Membership', membershipSchema);

export default Membership;
