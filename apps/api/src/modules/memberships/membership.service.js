import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import Membership, { serializeMembership } from './membership.model.js';
import { PERMISSIONS, hasPermission } from './permissions.js';

export const createMembershipRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await Membership.create(data);
    return doc.toObject();
  },

  async findById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return Membership.findById(id).lean();
  },

  async findByWorkspaceAndUser(workspaceId, userId) {
    if (
      !mongoose.Types.ObjectId.isValid(workspaceId) ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      return null;
    }
    return Membership.findOne({ workspaceId, userId }).lean();
  },

  async listActiveByWorkspace(workspaceId) {
    return Membership.find({ workspaceId, status: 'active' })
      .sort({ createdAt: 1 })
      .lean();
  },

  async listActiveByUser(userId) {
    return Membership.find({ userId, status: 'active' })
      .sort({ createdAt: 1 })
      .lean();
  },

  async countActiveOwners(workspaceId) {
    return Membership.countDocuments({
      workspaceId,
      role: 'owner',
      status: 'active',
    });
  },

  async updateById(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return Membership.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).lean();
  },
});

export const createMembershipService = ({
  membershipRepository = createMembershipRepository(),
  userRepository,
  auditService,
}) => {
  const listMembers = async ({ workspaceId }) => {
    const memberships = await membershipRepository.listActiveByWorkspace(workspaceId);
    const userIds = memberships.map((item) => String(item.userId));
    const users = await userRepository.findManyByIds(userIds);
    const userMap = new Map(users.map((user) => [String(user._id ?? user.id), user]));

    return memberships.map((membership) => {
      const user = userMap.get(String(membership.userId));
      return {
        ...serializeMembership(membership),
        user: user
          ? {
              id: String(user._id ?? user.id),
              fullName: user.fullName,
              email: user.email,
              status: user.status,
            }
          : null,
      };
    });
  };

  const addMember = async ({ workspaceId, actorMembership, email, role }) => {
    if (role === 'owner' && actorMembership.role !== 'owner') {
      throw ApiError.forbidden('Only a workspace owner can assign the owner role');
    }

    const targetUser = await userRepository.findByEmail(email.toLowerCase().trim());
    if (!targetUser) {
      throw ApiError.notFound('No registered user found with that email');
    }

    if (targetUser.status !== 'active') {
      throw ApiError.badRequest('Cannot add a suspended user to a workspace');
    }

    const targetUserId = String(targetUser._id ?? targetUser.id);
    const existing = await membershipRepository.findByWorkspaceAndUser(
      workspaceId,
      targetUserId
    );

    if (existing && existing.status === 'active') {
      throw ApiError.conflict('User is already an active member of this workspace');
    }

    const membership = existing
      ? await membershipRepository.updateById(existing._id ?? existing.id, {
          role,
          status: 'active',
          invitedByUserId: actorMembership.userId,
        })
      : await membershipRepository.create({
          workspaceId,
          userId: targetUserId,
          role,
          status: 'active',
          invitedByUserId: actorMembership.userId,
        });

    await auditService?.recordEvent({
      action: 'membership.added',
      actorType: 'user',
      actorUserId: String(actorMembership.userId),
      workspaceId: String(workspaceId),
      resourceType: 'membership',
      resourceId: String(membership._id ?? membership.id),
      metadata: { targetUserId, role },
    });

    return {
      ...serializeMembership(membership),
      user: {
        id: targetUserId,
        fullName: targetUser.fullName,
        email: targetUser.email,
        status: targetUser.status,
      },
    };
  };

  const updateMemberRole = async ({
    workspaceId,
    membershipId,
    actorMembership,
    role,
  }) => {
    if (!membershipRepository.isValidId(membershipId)) {
      throw ApiError.badRequest('Invalid membership identifier');
    }

    const target = await membershipRepository.findById(membershipId);
    if (
      !target ||
      String(target.workspaceId) !== String(workspaceId) ||
      target.status !== 'active'
    ) {
      throw ApiError.notFound('Workspace membership not found');
    }

    if (
      (role === 'owner' || target.role === 'owner') &&
      actorMembership.role !== 'owner'
    ) {
      throw ApiError.forbidden('Only a workspace owner can modify owner roles');
    }

    if (target.role === 'owner' && role !== 'owner') {
      const ownerCount = await membershipRepository.countActiveOwners(workspaceId);
      if (ownerCount <= 1) {
        throw ApiError.conflict(
          'Workspace must retain at least one active owner'
        );
      }
    }

    const updated = await membershipRepository.updateById(
      target._id ?? target.id,
      { role }
    );

    await auditService?.recordEvent({
      action: 'membership.role_updated',
      actorType: 'user',
      actorUserId: String(actorMembership.userId),
      workspaceId: String(workspaceId),
      resourceType: 'membership',
      resourceId: String(target._id ?? target.id),
      metadata: { previousRole: target.role, nextRole: role },
    });

    return serializeMembership(updated);
  };

  const removeMember = async ({ workspaceId, membershipId, actorMembership }) => {
    if (!membershipRepository.isValidId(membershipId)) {
      throw ApiError.badRequest('Invalid membership identifier');
    }

    const target = await membershipRepository.findById(membershipId);
    if (
      !target ||
      String(target.workspaceId) !== String(workspaceId) ||
      target.status !== 'active'
    ) {
      throw ApiError.notFound('Workspace membership not found');
    }

    const isSelfLeave = String(target._id ?? target.id) === String(actorMembership.id);
    if (!isSelfLeave && !hasPermission(actorMembership.role, PERMISSIONS.MEMBERS_MANAGE)) {
      throw ApiError.forbidden('Insufficient workspace permissions for this action');
    }

    if (!isSelfLeave && target.role === 'owner' && actorMembership.role !== 'owner') {
      throw ApiError.forbidden('Only a workspace owner can remove another owner');
    }

    if (target.role === 'owner') {
      const ownerCount = await membershipRepository.countActiveOwners(workspaceId);
      if (ownerCount <= 1) {
        throw ApiError.conflict(
          'Workspace must retain at least one active owner'
        );
      }
    }

    await membershipRepository.updateById(target._id ?? target.id, {
      status: 'revoked',
    });

    await auditService?.recordEvent({
      action: 'membership.removed',
      actorType: 'user',
      actorUserId: String(actorMembership.userId),
      workspaceId: String(workspaceId),
      resourceType: 'membership',
      resourceId: String(target._id ?? target.id),
      metadata: { targetUserId: String(target.userId), isSelfLeave },
    });

    return { removed: true };
  };

  return {
    listMembers,
    addMember,
    updateMemberRole,
    removeMember,
  };
};
