import type { Capabilities, WorkspaceRole } from '@/types/domain';

/** Used before a person has any workspace. */
export const NO_CAPABILITIES: Capabilities = {
  viewCollections: false,
  manageCollections: false,
  manageProviders: false,
  manageQr: false,
  createRequests: false,
  viewTeam: false,
  manageTeam: false,
};

export const ALL_ROLES: WorkspaceRole[] = [
  'owner',
  'admin',
  'cashier',
  'collector',
  'viewer',
];

/**
 * What each role may do. The app uses this to hide buttons it cannot use;
 * the server repeats every check and is the real gatekeeper.
 */
export function capabilitiesFor(role: WorkspaceRole): Capabilities {
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin';
  return {
    viewCollections: ['owner', 'admin', 'collector', 'viewer'].includes(role),
    manageCollections: ['owner', 'admin', 'collector'].includes(role),
    manageProviders: isOwner || isAdmin,
    manageQr: isOwner || isAdmin,
    createRequests: ['owner', 'admin', 'cashier'].includes(role),
    viewTeam: true,
    manageTeam: isOwner || isAdmin,
  };
}

const ASSIGNABLE_BY: Record<WorkspaceRole, WorkspaceRole[]> = {
  owner: ['admin', 'cashier', 'collector', 'viewer'],
  admin: ['cashier', 'collector', 'viewer'],
  cashier: [],
  collector: [],
  viewer: [],
};

/** Roles the actor may give to someone else. Nobody can hand out "owner". */
export function assignableRoles(actor: WorkspaceRole): WorkspaceRole[] {
  return ASSIGNABLE_BY[actor];
}

/** Whether the actor may change or remove someone who currently has this role. */
export function canModifyMember(
  actor: WorkspaceRole,
  target: WorkspaceRole,
): boolean {
  return ASSIGNABLE_BY[actor].includes(target);
}
