import type {
  PaymentRequest,
  ProviderConnection,
  Transaction,
} from '@/types/domain';

import { buildMockTransactions, mockProviders } from './data';

type RawRequest = Omit<PaymentRequest, 'status'> & {
  /** "expired" is never stored; it is derived from expiresAt when read. */
  status: 'pending' | 'paid' | 'cancelled';
};

/**
 * In-memory state shared by the mock services, so a change made on one screen
 * shows up on the others. It resets when the app restarts. The real backend
 * replaces this entirely.
 */
export const store: {
  providers: ProviderConnection[];
  transactions: Transaction[];
  requests: RawRequest[];
  staticQrToken: string;
  staticQrActive: boolean;
  counters: { request: number; transaction: number };
} = {
  providers: [...mockProviders],
  transactions: buildMockTransactions(),
  requests: [],
  staticQrToken: 'rcv_demo4f8k2m9x1a7q',
  staticQrActive: true,
  counters: { request: 0, transaction: 12 },
};

export type { RawRequest };
