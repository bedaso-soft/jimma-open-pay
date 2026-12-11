import ApiError from '../../utils/ApiError.js';

export const WORKSPACE_ROLES = Object.freeze([
  'owner',
  'admin',
  'cashier',
  'viewer',
]);

export const PERMISSIONS = Object.freeze({
  WORKSPACE_READ: 'workspace:read',
  WORKSPACE_MANAGE: 'workspace:manage',
  MEMBERS_READ: 'members:read',
  MEMBERS_MANAGE: 'members:manage',
  ACCOUNTS_READ: 'accounts:read',
  ACCOUNTS_MANAGE: 'accounts:manage',
  PROVIDERS_READ: 'providers:read',
  PROVIDERS_MANAGE: 'providers:manage',
  PAYMENTS_READ: 'payments:read',
  PAYMENTS_COLLECT: 'payments:collect',
  RECONCILIATION_MANAGE: 'reconciliation:manage',
});

export const ROLE_PERMISSIONS = Object.freeze({
  owner: Object.freeze(Object.values(PERMISSIONS)),
  admin: Object.freeze([
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.WORKSPACE_MANAGE,
    PERMISSIONS.MEMBERS_READ,
    PERMISSIONS.MEMBERS_MANAGE,
    PERMISSIONS.ACCOUNTS_READ,
    PERMISSIONS.ACCOUNTS_MANAGE,
    PERMISSIONS.PROVIDERS_READ,
    PERMISSIONS.PROVIDERS_MANAGE,
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.PAYMENTS_COLLECT,
    PERMISSIONS.RECONCILIATION_MANAGE,
  ]),
  cashier: Object.freeze([
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.ACCOUNTS_READ,
    PERMISSIONS.PROVIDERS_READ,
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.PAYMENTS_COLLECT,
  ]),
  viewer: Object.freeze([
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.ACCOUNTS_READ,
    PERMISSIONS.PROVIDERS_READ,
    PERMISSIONS.PAYMENTS_READ,
  ]),
});

export const getPermissionsForRole = (role) => ROLE_PERMISSIONS[role] || [];

export const hasPermission = (role, permission) =>
  getPermissionsForRole(role).includes(permission);

export const createRequireWorkspacePermission = ({
  workspaceRepository,
  membershipRepository,
  serializeWorkspace,
  serializeMembership,
}) => {
  return (permission) => async (req, _res, next) => {
    const { workspaceId } = req.params;

    if (!workspaceRepository.isValidId(workspaceId)) {
      return next(ApiError.badRequest('Invalid workspace identifier'));
    }

    const workspace = await workspaceRepository.findById(workspaceId);
    if (!workspace) {
      return next(ApiError.notFound('Workspace not found'));
    }

    if (workspace.status !== 'active') {
      return next(ApiError.forbidden('Workspace is suspended'));
    }

    const membership = await membershipRepository.findByWorkspaceAndUser(
      workspaceId,
      req.user.id
    );

    if (!membership || membership.status !== 'active') {
      return next(ApiError.forbidden('You do not have access to this workspace'));
    }

    if (permission && !hasPermission(membership.role, permission)) {
      return next(
        ApiError.forbidden('Insufficient workspace permissions for this action')
      );
    }

    req.workspace = serializeWorkspace(workspace);
    req.membership = serializeMembership(membership);

    return next();
  };
};
