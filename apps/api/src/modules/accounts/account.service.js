import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import { PERMISSIONS, hasPermission } from '../memberships/permissions.js';
import Account, { serializeAccount } from './account.model.js';

export const createAccountRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await Account.create(data);
    return doc.toObject();
  },

  async findById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return Account.findById(id).lean();
  },

  async findPersonalByUserId(userId) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return null;
    }
    return Account.findOne({ ownerUserId: userId, type: 'personal' }).lean();
  },

  async listByWorkspaceId(workspaceId) {
    if (!mongoose.Types.ObjectId.isValid(workspaceId)) {
      return [];
    }
    return Account.find({ workspaceId, type: 'business' })
      .sort({ createdAt: 1 })
      .lean();
  },

  async listByWorkspaceIds(workspaceIds) {
    const validIds = workspaceIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return [];
    }
    return Account.find({ workspaceId: { $in: validIds }, type: 'business' })
      .sort({ createdAt: 1 })
      .lean();
  },

  async updateById(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return Account.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).lean();
  },
});

export const createAccountService = ({
  accountRepository = createAccountRepository(),
  membershipRepository,
}) => {
  const ensurePersonalAccount = async (user) => {
    const userId = String(user._id ?? user.id);
    const existing = await accountRepository.findPersonalByUserId(userId);
    if (existing) {
      return serializeAccount(existing);
    }

    try {
      const created = await accountRepository.create({
        type: 'personal',
        name: `${user.fullName} Personal`,
        ownerUserId: userId,
        workspaceId: null,
        defaultCurrency: 'ETB',
        status: 'active',
      });
      return serializeAccount(created);
    } catch (error) {
      if (error?.code === 11000) {
        const retried = await accountRepository.findPersonalByUserId(userId);
        if (retried) {
          return serializeAccount(retried);
        }
      }
      throw error;
    }
  };

  const ensureDefaultWorkspaceAccount = async (workspace) => {
    const workspaceId = String(workspace._id ?? workspace.id);
    const existing = await accountRepository.listByWorkspaceId(workspaceId);
    if (existing.length > 0) {
      return serializeAccount(existing[0]);
    }

    const created = await accountRepository.create({
      type: 'business',
      name: `${workspace.name} Main Account`,
      ownerUserId: null,
      workspaceId,
      defaultCurrency: workspace.defaultCurrency || 'ETB',
      status: 'active',
    });

    return serializeAccount(created);
  };

  const listAccessibleAccounts = async ({ userId }) => {
    const personal = await accountRepository.findPersonalByUserId(userId);
    const memberships = await membershipRepository.listActiveByUser(userId);
    const workspaceIds = memberships.map((item) => String(item.workspaceId));
    const business = await accountRepository.listByWorkspaceIds(workspaceIds);

    const personalAccount = personal ? serializeAccount(personal) : null;
    const businessAccounts = business.map(serializeAccount);

    return {
      personalAccount,
      businessAccounts,
      accounts: [
        ...(personalAccount ? [personalAccount] : []),
        ...businessAccounts,
      ],
    };
  };

  const listWorkspaceAccounts = async ({ workspaceId }) => {
    const accounts = await accountRepository.listByWorkspaceId(workspaceId);
    return accounts.map(serializeAccount);
  };

  const createWorkspaceAccount = async ({
    workspaceId,
    name,
    defaultCurrency = 'ETB',
    description = '',
  }) => {
    const account = await accountRepository.create({
      type: 'business',
      name: name.trim(),
      ownerUserId: null,
      workspaceId,
      defaultCurrency,
      description,
      status: 'active',
    });

    return serializeAccount(account);
  };

  const assertAccountAccess = async ({ accountId, userId, requiredPermission }) => {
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
      return account;
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      String(account.workspaceId),
      userId
    );
    if (!membership || membership.status !== 'active') {
      throw ApiError.forbidden('You do not have access to this account');
    }

    if (requiredPermission && !hasPermission(membership.role, requiredPermission)) {
      throw ApiError.forbidden(
        'Insufficient workspace permissions for this account action'
      );
    }

    return account;
  };

  const getAccessibleAccount = async ({ accountId, userId }) => {
    const account = await assertAccountAccess({
      accountId,
      userId,
      requiredPermission: PERMISSIONS.ACCOUNTS_READ,
    });
    return serializeAccount(account);
  };

  const updateAccessibleAccount = async ({ accountId, userId, updates }) => {
    const account = await assertAccountAccess({
      accountId,
      userId,
      requiredPermission: PERMISSIONS.ACCOUNTS_MANAGE,
    });

    if (account.type === 'personal' && updates.status === 'archived') {
      throw ApiError.badRequest('Personal accounts cannot be archived');
    }

    const updated = await accountRepository.updateById(accountId, updates);
    return serializeAccount(updated);
  };

  return {
    ensurePersonalAccount,
    ensureDefaultWorkspaceAccount,
    listAccessibleAccounts,
    listWorkspaceAccounts,
    createWorkspaceAccount,
    getAccessibleAccount,
    updateAccessibleAccount,
  };
};
