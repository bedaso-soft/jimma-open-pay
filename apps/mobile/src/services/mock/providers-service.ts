import type { ProvidersService } from '@/services/types';
import type { AvailableProvider, WorkspaceRole } from '@/types/domain';

import { mockWorkspace } from './data';
import { delay } from './helpers';
import { store } from './store';

const CATALOG: AvailableProvider[] = [
  { id: 'provider-bank', name: 'Mock Bank' },
  { id: 'provider-wallet', name: 'Mock Wallet' },
  { id: 'provider-momo', name: 'Mock Mobile Money' },
  { id: 'provider-card', name: 'Mock Card Gateway' },
];

const MANAGER_ROLES: WorkspaceRole[] = ['owner', 'admin'];

// The mock repeats the permission check on every write, because the real
// server must never trust the app to have hidden a button.
function assertCanManage(): void {
  if (!MANAGER_ROLES.includes(mockWorkspace.role)) {
    throw new Error('forbidden');
  }
}

export const mockProvidersService: ProvidersService = {
  async getOverview() {
    await delay();
    return {
      connected: [...store.providers],
      available: CATALOG.filter(
        (item) => !store.providers.some((p) => p.id === item.id),
      ),
      canManage: MANAGER_ROLES.includes(mockWorkspace.role),
    };
  },

  async connect(providerId) {
    await delay();
    assertCanManage();
    const item = CATALOG.find((c) => c.id === providerId);
    if (!item || store.providers.some((p) => p.id === providerId)) {
      throw new Error('not_available');
    }
    store.providers = [
      ...store.providers,
      { id: item.id, name: item.name, status: 'connected', isTest: true },
    ];
  },

  async setEnabled(providerId, enabled) {
    await delay(250);
    assertCanManage();
    store.providers = store.providers.map((p) =>
      p.id === providerId && (p.status === 'connected' || p.status === 'disabled')
        ? { ...p, status: enabled ? 'connected' : 'disabled' }
        : p,
    );
  },

  async finishSetup(providerId) {
    await delay();
    assertCanManage();
    store.providers = store.providers.map((p) =>
      p.id === providerId && p.status === 'action_required'
        ? { ...p, status: 'connected' }
        : p,
    );
  },
};
