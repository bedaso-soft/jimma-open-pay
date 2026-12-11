import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { NO_CAPABILITIES, capabilitiesFor } from '@/lib/permissions';
import type { SessionService } from '@/services/types';
import type { SessionInfo, Workspace } from '@/types/domain';

import { delay } from './helpers';
import {
  activeUser,
  addWorkspace,
  currentAccount,
  setActiveWorkspace,
} from './workspaces';

const MAX_WORKSPACES = 10;
let workspaceCounter = 0;

function snapshot(): SessionInfo {
  const account = currentAccount();
  const active = account.workspaces.find((w) => w.id === account.activeWorkspaceId);
  return {
    user: activeUser(),
    workspaces: account.workspaces.map((w) => ({ ...w })),
    activeWorkspaceId: active?.id ?? null,
    capabilities: active ? capabilitiesFor(active.role) : NO_CAPABILITIES,
  };
}

export const mockSessionService: SessionService = {
  async getSession() {
    await delay(150);
    return snapshot();
  },

  async createWorkspace(input) {
    await delay(500);
    const account = currentAccount();
    const name = input.name.trim();
    if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
      throw new Error('invalid_name');
    }
    if (input.kind !== 'business' && input.kind !== 'personal') {
      throw new Error('invalid_kind');
    }
    if (account.workspaces.length >= MAX_WORKSPACES) {
      throw new Error('too_many_workspaces');
    }
    workspaceCounter += 1;
    const workspace: Workspace = {
      id: `ws-${workspaceCounter}`,
      name,
      kind: input.kind,
      // Whoever creates a workspace owns it.
      role: 'owner',
    };
    addWorkspace(workspace);
    return snapshot();
  },

  async switchWorkspace(workspaceId) {
    await delay(250);
    // The server only switches to a workspace the person belongs to.
    setActiveWorkspace(workspaceId);
    return snapshot();
  },
};
