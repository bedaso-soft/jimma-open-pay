import {
  EXPIRY_OPTIONS_MINUTES,
  MAX_DESCRIPTION_LENGTH,
  MAX_ORDER_REFERENCE_LENGTH,
  MAX_REQUEST_MINOR,
} from '@/lib/limits';
import type { ReceiveService } from '@/services/types';
import type { PaymentRequest, WorkspaceRole } from '@/types/domain';

import { mockWorkspace } from './data';
import { delay, randomToken, withDerivedStatus } from './helpers';
import { store } from './store';

const MANAGE_ROLES: WorkspaceRole[] = ['owner', 'admin'];
const CREATE_ROLES: WorkspaceRole[] = ['owner', 'admin', 'cashier'];

// The mock repeats every permission and validation check on each write,
// because the real server must never trust the app to have hidden a button
// or validated a form.
function assertCanManageQr(): void {
  if (!MANAGE_ROLES.includes(mockWorkspace.role)) {
    throw new Error('forbidden');
  }
}

function assertCanCreate(): void {
  if (!CREATE_ROLES.includes(mockWorkspace.role)) {
    throw new Error('forbidden');
  }
}

function findRaw(id: string) {
  const request = store.requests.find((r) => r.id === id);
  if (!request) {
    throw new Error('not_found');
  }
  return request;
}

export const mockReceiveService: ReceiveService = {
  async getOverview() {
    await delay();
    const requests = store.requests
      .map(withDerivedStatus)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      qr: {
        token: store.staticQrToken,
        receiverName: mockWorkspace.name,
        active: store.staticQrActive,
      },
      requests,
      canManageQr: MANAGE_ROLES.includes(mockWorkspace.role),
      canCreateRequests: CREATE_ROLES.includes(mockWorkspace.role),
    };
  },

  async rotateStaticQr() {
    await delay();
    assertCanManageQr();
    store.staticQrToken = randomToken('rcv');
    store.staticQrActive = true;
  },

  async setStaticQrActive(active) {
    await delay(250);
    assertCanManageQr();
    store.staticQrActive = active;
  },

  async getRequest(id) {
    await delay(250);
    return withDerivedStatus(findRaw(id));
  },

  async createRequest(input) {
    await delay(500);
    assertCanCreate();

    if (
      !Number.isSafeInteger(input.amountMinor) ||
      input.amountMinor <= 0 ||
      input.amountMinor > MAX_REQUEST_MINOR
    ) {
      throw new Error('invalid_amount');
    }
    if (!(EXPIRY_OPTIONS_MINUTES as readonly number[]).includes(input.expiresInMinutes)) {
      throw new Error('invalid_expiry');
    }
    const description = input.description.trim();
    const orderReference = input.orderReference.trim();
    if (
      description.length > MAX_DESCRIPTION_LENGTH ||
      orderReference.length > MAX_ORDER_REFERENCE_LENGTH
    ) {
      throw new Error('invalid_text');
    }

    store.counters.request += 1;
    const now = Date.now();
    const request: PaymentRequest = {
      id: `req-${store.counters.request}`,
      token: randomToken('req'),
      reference: `JOP-REQ-${String(store.counters.request).padStart(4, '0')}`,
      orderReference,
      description,
      amountMinor: input.amountMinor,
      currency: 'ETB',
      status: 'pending',
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + input.expiresInMinutes * 60_000).toISOString(),
      transactionId: null,
      isTest: true,
    };
    store.requests = [request as (typeof store.requests)[number], ...store.requests];
    return request;
  },

  async cancelRequest(id) {
    await delay(300);
    assertCanCreate();
    const current = withDerivedStatus(findRaw(id));
    if (current.status !== 'pending') {
      throw new Error('conflict');
    }
    store.requests = store.requests.map((r) =>
      r.id === id ? { ...r, status: 'cancelled' } : r,
    );
  },
};
