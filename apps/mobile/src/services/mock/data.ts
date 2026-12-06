import type {
  PaymentStatus,
  ProviderConnection,
  Transaction,
  UserProfile,
  Workspace,
} from '@/types/domain';

// Everything in this file is simulated. It is never real money.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const mockUser: UserProfile = {
  id: 'user-demo',
  fullName: 'Demo User',
};

export const mockWorkspace: Workspace = {
  id: 'workspace-demo',
  name: 'Demo Cafeteria',
  kind: 'business',
  role: 'owner',
};

export const mockProviders: ProviderConnection[] = [
  { id: 'provider-bank', name: 'Mock Bank', status: 'connected', isTest: true },
  { id: 'provider-wallet', name: 'Mock Wallet', status: 'connected', isTest: true },
  {
    id: 'provider-momo',
    name: 'Mock Mobile Money',
    status: 'action_required',
    isTest: true,
  },
];

type Seed = [
  counterparty: string,
  amountMinor: number,
  status: PaymentStatus,
  provider: string,
  agoMs: number,
];

const SEEDS: Seed[] = [
  ['Almaz T.', 4500, 'confirmed', 'Mock Wallet', 4 * MINUTE],
  ['Guest payer', 12000, 'pending', 'Mock Bank', 18 * MINUTE],
  ['Dawit K.', 25000, 'confirmed', 'Mock Bank', 55 * MINUTE],
  ['Guest payer', 8000, 'failed', 'Mock Wallet', 2 * HOUR],
  ['Hana M.', 15000, 'confirmed', 'Mock Wallet', 3 * HOUR],
  ['Guest payer', 6000, 'confirmed', 'Mock Bank', DAY + 2 * HOUR],
  ['Samuel B.', 32000, 'confirmed', 'Mock Bank', 2 * DAY + HOUR],
  ['Guest payer', 9500, 'confirmed', 'Mock Wallet', 3 * DAY + HOUR],
  ['Guest payer', 4000, 'expired', 'Mock Wallet', 3 * DAY + 3 * HOUR],
  ['Meron A.', 21000, 'confirmed', 'Mock Bank', 4 * DAY + HOUR],
  ['Guest payer', 17500, 'confirmed', 'Mock Wallet', 5 * DAY + HOUR],
  ['Tigist W.', 28000, 'confirmed', 'Mock Bank', 6 * DAY + HOUR],
];

/** Built fresh each call so the times are always relative to "now". */
export function buildMockTransactions(): Transaction[] {
  const now = Date.now();

  return SEEDS.map(
    ([counterpartyName, amountMinor, status, providerName, agoMs], index) => ({
      id: `tx-${index + 1}`,
      direction: 'received' as const,
      counterpartyName,
      amountMinor,
      currency: 'ETB' as const,
      status,
      providerName,
      createdAt: new Date(now - agoMs).toISOString(),
      reference: `JOP-TEST-${String(index + 1).padStart(4, '0')}`,
      isTest: true,
    }),
  );
}
