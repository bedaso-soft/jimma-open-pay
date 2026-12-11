import crypto from 'node:crypto';
import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import { serializeMembership } from '../memberships/membership.model.js';
import { getPermissionsForRole } from '../memberships/permissions.js';
import Workspace, { serializeWorkspace } from './workspace.model.js';

const slugifyName = (name) => {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  return base || 'workspace';
};

export const createWorkspaceRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await Workspace.create(data);
    return doc.toObject();
  },

  async findById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return Workspace.findById(id).lean();
  },

  async findBySlug(slug) {
    return Workspace.findOne({ slug: slug.toLowerCase().trim() }).lean();
  },

  async findManyByIds(ids) {
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return [];
    }
    return Workspace.find({ _id: { $in: validIds } }).lean();
  },

  async updateById(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return Workspace.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).lean();
  },

  async deleteById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return;
    }
    await Workspace.findByIdAndDelete(id);
  },
});

export const createWorkspaceService = ({
  workspaceRepository = createWorkspaceRepository(),
  membershipRepository,
  accountService,
  auditService,
}) => {
  const resolveUniqueSlug = async (name, requestedSlug) => {
    if (requestedSlug) {
      const normalized = requestedSlug.toLowerCase().trim();
      const existing = await workspaceRepository.findBySlug(normalized);
      if (existing) {
        throw ApiError.conflict('Workspace slug is already taken');
      }
      return normalized;
    }

    const base = slugifyName(name);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = crypto.randomBytes(3).toString('hex');
      const candidate = `${base}-${suffix}`;
      const existing = await workspaceRepository.findBySlug(candidate);
      if (!existing) {
        return candidate;
      }
    }

    return `${base}-${Date.now()}`;
  };

  const createWorkspace = async ({
    userId,
    name,
    slug,
    category = 'merchant',
    description = '',
    defaultCurrency = 'ETB',
  }) => {
    const resolvedSlug = await resolveUniqueSlug(name, slug);

    const workspace = await workspaceRepository.create({
      name: name.trim(),
      slug: resolvedSlug,
      category,
      description,
      defaultCurrency,
      status: 'active',
      createdByUserId: userId,
    });

    const workspaceId = String(workspace._id ?? workspace.id);

    try {
      const membership = await membershipRepository.create({
        workspaceId,
        userId,
        role: 'owner',
        status: 'active',
        invitedByUserId: userId,
      });

      const defaultAccount =
        await accountService.ensureDefaultWorkspaceAccount(workspace);

      await auditService?.recordEvent({
        action: 'workspace.created',
        actorType: 'user',
        actorUserId: String(userId),
        workspaceId,
        accountId: defaultAccount.id,
        resourceType: 'workspace',
        resourceId: workspaceId,
        metadata: { category, defaultCurrency },
      });

      return {
        workspace: serializeWorkspace(workspace),
        membership: {
          ...serializeMembership(membership),
          permissions: getPermissionsForRole('owner'),
        },
        defaultAccount,
      };
    } catch (error) {
      await workspaceRepository.deleteById(workspaceId);
      throw error;
    }
  };

  const listUserWorkspaces = async ({ userId }) => {
    const memberships = await membershipRepository.listActiveByUser(userId);
    if (memberships.length === 0) {
      return [];
    }

    const workspaceIds = memberships.map((item) => String(item.workspaceId));
    const workspaces = await workspaceRepository.findManyByIds(workspaceIds);
    const workspaceMap = new Map(
      workspaces.map((item) => [String(item._id ?? item.id), item])
    );

    const results = [];
    for (const membership of memberships) {
      const workspace = workspaceMap.get(String(membership.workspaceId));
      if (!workspace || workspace.status !== 'active') {
        continue;
      }

      results.push({
        workspace: serializeWorkspace(workspace),
        membership: {
          ...serializeMembership(membership),
          permissions: getPermissionsForRole(membership.role),
        },
      });
    }

    return results;
  };

  const updateWorkspace = async ({ workspaceId, updates }) => {
    if (updates.slug) {
      const normalized = updates.slug.toLowerCase().trim();
      const existing = await workspaceRepository.findBySlug(normalized);
      if (existing && String(existing._id ?? existing.id) !== String(workspaceId)) {
        throw ApiError.conflict('Workspace slug is already taken');
      }
      updates.slug = normalized;
    }

    const updated = await workspaceRepository.updateById(workspaceId, updates);
    if (!updated) {
      throw ApiError.notFound('Workspace not found');
    }

    return serializeWorkspace(updated);
  };

  return {
    createWorkspace,
    listUserWorkspaces,
    updateWorkspace,
  };
};
