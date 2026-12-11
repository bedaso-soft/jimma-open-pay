import { randomToken } from './helpers';
import type {
  Collection,
  Contribution,
  Contributor,
  PaymentAttempt,
  PaymentRequest,
  PaymentScenario,
  ProviderConnection,
  TeamMember,
  Transaction,
  TransactionHistoryEntry,
} from '@/types/domain';

import { buildMockTransactions, mockProviders } from './data';
import {
  MAIN_WORKSPACE_ID,
  OTHER_MEMBERS,
  activeUser,
  activeWorkspaceId,
  findWorkspaceById,
} from './workspaces';

export type RawRequest = Omit<PaymentRequest, 'status'> & {
  /** "expired" is never stored; it is derived from expiresAt when read. */
  status: 'pending' | 'paid' | 'cancelled';
};

/** A contribution plus the server-side details the app never sees. */
export type RawContribution = Contribution & {
  collectionId: string;
  /** The activity row that mirrors this contribution. */
  transactionId: string;
};

/** An attempt plus the server-side details the app never sees. */
export type RawAttempt = PaymentAttempt & {
  kind: 'receiver' | 'request';
  targetToken: string;
  providerId: string;
  idempotencyKey: string;
  scenario: PaymentScenario;
};

/** Everything that belongs to ONE workspace. */
export type WorkspaceState = {
  providers: ProviderConnection[];
  transactions: Transaction[];
  requests: RawRequest[];
  attempts: RawAttempt[];
  /** Status history per transaction id, recorded as events are applied. */
  history: Record<string, TransactionHistoryEntry[]>;
  collections: Collection[];
  members: Record<string, Contributor[]>;
  contributions: RawContribution[];
  /** Recorded payouts, keyed by "collectionId:cycle". */
  payouts: Record<string, string>;
  /** Provider events already applied. Repeats are ignored (webhook dedupe). */
  processedEvents: Set<string>;
  /** Demo requests that have been paid. A fixed request is paid only once. */
  demoPaid: Set<string>;
  demoRequestExpiresAt: string;
  staticQrToken: string;
  staticQrActive: boolean;
  team: TeamMember[];
  counters: {
    request: number;
    transaction: number;
    attempt: number;
    collection: number;
    contributor: number;
    contribution: number;
    member: number;
  };
};

function createState(workspaceId: string): WorkspaceState {
  const isMain = workspaceId === MAIN_WORKSPACE_ID;
  const others = OTHER_MEMBERS[workspaceId] ?? [];
  const you = activeUser();

  return {
    providers: [...mockProviders],
    // Only the main workspace starts with history; the others start empty.
    transactions: isMain ? buildMockTransactions() : [],
    requests: [],
    attempts: [],
    history: {},
    collections: [],
    members: {},
    contributions: [],
    payouts: {},
    processedEvents: new Set<string>(),
    demoPaid: new Set<string>(),
    demoRequestExpiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
    staticQrToken: isMain ? 'rcv_demo4f8k2m9x1a7q' : randomToken('rcv'),
    staticQrActive: true,
    team: [
      {
        id: 'member-you',
        name: you.fullName,
        phone: you.phone,
        // The role shown for "you" is read from the workspace, never stored here.
        role: findWorkspaceById(workspaceId)?.role ?? 'owner',
        status: 'active',
        isYou: true,
      },
      ...others.map((m) => ({ ...m, isYou: false })),
    ],
    counters: {
      request: 0,
      transaction: isMain ? 12 : 0,
      attempt: 0,
      collection: 0,
      contributor: 0,
      contribution: 0,
      member: 0,
    },
  };
}

const states = new Map<string, WorkspaceState>();

export function stateFor(workspaceId: string): WorkspaceState {
  let state = states.get(workspaceId);
  if (!state) {
    state = createState(workspaceId);
    states.set(workspaceId, state);
  }
  return state;
}

/**
 * The data of the ACTIVE workspace. Every mock service reads and writes
 * `store.something`, so switching workspace switches all of its data at once.
 */
export const store: WorkspaceState = new Proxy({} as WorkspaceState, {
  get: (_target, prop) => Reflect.get(stateFor(activeWorkspaceId()), prop),
  set: (_target, prop, value) => Reflect.set(stateFor(activeWorkspaceId()), prop, value),
});

export function recordHistory(
  transactionId: string,
  entry: TransactionHistoryEntry,
): void {
  store.history[transactionId] = [...(store.history[transactionId] ?? []), entry];
}
