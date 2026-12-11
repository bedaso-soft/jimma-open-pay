import type { TeamMember, UserProfile, Workspace } from '@/types/domain';

import { hashPassword } from './crypto';

/**
 * The mock server keeps a list of accounts. Each account has its own
 * workspaces, and each workspace has its own data and the person's role in it.
 */
export const MAIN_WORKSPACE_ID = 'workspace-cafeteria';

/** The demo account's workspaces. */
export const WORKSPACES: Workspace[] = [
  { id: MAIN_WORKSPACE_ID, name: 'Demo Cafeteria', kind: 'business', role: 'owner' },
  { id: 'workspace-iqub', name: 'Neighborhood Iqub', kind: 'business', role: 'collector' },
  { id: 'workspace-shop', name: 'Partner Shop', kind: 'business', role: 'cashier' },
  { id: 'workspace-personal', name: 'My personal account', kind: 'personal', role: 'owner' },
];

/** Other people in each of the demo account's workspaces. */
export const OTHER_MEMBERS: Record<string, Omit<TeamMember, 'isYou'>[]> = {
  'workspace-cafeteria': [
    { id: 'member-hana', name: 'Hana M.', phone: '+251911000001', role: 'admin', status: 'active' },
    { id: 'member-almaz', name: 'Almaz T.', phone: '+251911000002', role: 'cashier', status: 'active' },
    { id: 'member-dawit', name: 'Dawit K.', phone: '+251911000003', role: 'viewer', status: 'active' },
  ],
  'workspace-iqub': [
    { id: 'member-samuel', name: 'Samuel B.', phone: '+251911000004', role: 'owner', status: 'active' },
  ],
  'workspace-shop': [
    { id: 'member-meron', name: 'Meron A.', phone: '+251911000005', role: 'owner', status: 'active' },
  ],
  'workspace-personal': [],
};

export type Account = {
  id: string;
  fullName: string;
  /** Normalized Ethiopian number, +251XXXXXXXXX. */
  phone: string;
  /** salt$hash. Never the password itself. */
  passwordHash: string;
  /** False until the phone number is confirmed with a code. */
  verified: boolean;
  /** Raising this signs the account out everywhere. */
  tokenVersion: number;
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
};

export const DEMO_ACCOUNT_ID = 'user-demo';
export const DEMO_PHONE = '+251911000000';
export const DEMO_PASSWORD = 'Demo@1234';

export const accounts: Account[] = [
  {
    id: DEMO_ACCOUNT_ID,
    fullName: 'Demo User',
    phone: DEMO_PHONE,
    passwordHash: hashPassword(DEMO_PASSWORD, 'demo-salt'),
    verified: true,
    tokenVersion: 1,
    workspaces: WORKSPACES,
    activeWorkspaceId: MAIN_WORKSPACE_ID,
  },
];

// The mock starts with the demo account signed in so every test and screen has
// data. The real app signs out on start unless it holds a valid refresh token.
let currentAccountId: string | null = DEMO_ACCOUNT_ID;

export function currentAccountOrNull(): Account | null {
  return accounts.find((a) => a.id === currentAccountId) ?? null;
}

/** Every call that needs a signed-in person goes through this. */
export function currentAccount(): Account {
  const account = currentAccountOrNull();
  if (!account) {
    throw new Error('unauthenticated');
  }
  return account;
}

export function setCurrentAccount(id: string | null): void {
  currentAccountId = id;
}

export function activeUser(): UserProfile {
  const account = currentAccount();
  return { id: account.id, fullName: account.fullName, phone: account.phone };
}

export function activeWorkspaceId(): string {
  const account = currentAccount();
  if (!account.activeWorkspaceId) {
    throw new Error('no_workspace');
  }
  return account.activeWorkspaceId;
}

export function activeWorkspace(): Workspace {
  const account = currentAccount();
  const workspace = account.workspaces.find((w) => w.id === account.activeWorkspaceId);
  if (!workspace) {
    throw new Error('no_workspace');
  }
  return workspace;
}

export function setActiveWorkspace(id: string): void {
  const account = currentAccount();
  if (!account.workspaces.some((w) => w.id === id)) {
    throw new Error('not_found');
  }
  account.activeWorkspaceId = id;
}

export function addWorkspace(workspace: Workspace): void {
  const account = currentAccount();
  account.workspaces = [...account.workspaces, workspace];
  account.activeWorkspaceId = workspace.id;
}

export function findWorkspaceById(id: string): Workspace | undefined {
  for (const account of accounts) {
    const found = account.workspaces.find((w) => w.id === id);
    if (found) {
      return found;
    }
  }
  return undefined;
}

/**
 * Always reflects the ACTIVE workspace, so existing code that reads
 * `mockWorkspace.role` or `.name` keeps working after a switch.
 * Reads and writes go to the plain workspace object. Never return this proxy
 * as data; return a copy of `activeWorkspace()` instead.
 */
export const mockWorkspace: Workspace = new Proxy({} as Workspace, {
  get: (_target, prop) => Reflect.get(activeWorkspace(), prop),
  set: (_target, prop, value) => Reflect.set(activeWorkspace(), prop, value),
});
