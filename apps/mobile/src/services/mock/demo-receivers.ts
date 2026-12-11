import type { PayProvider } from '@/types/domain';

// Simulated receivers so the Pay flow can be tried without a second phone.

const BANK: PayProvider = { id: 'provider-bank', name: 'Mock Bank', isTest: true };
const WALLET: PayProvider = { id: 'provider-wallet', name: 'Mock Wallet', isTest: true };
const MOMO: PayProvider = { id: 'provider-momo', name: 'Mock Mobile Money', isTest: true };

export type DemoDef = {
  id: string;
  name: string;
  kind: 'receiver' | 'request';
  token: string;
  accepted: PayProvider[];
  request?: { amountMinor: number; description: string; reference: string };
};

export const DEMO_RECEIVERS: DemoDef[] = [
  {
    id: 'demo-coffee',
    name: 'Jimma Coffee House',
    kind: 'receiver',
    token: 'rcv_demo_coffee_0001',
    accepted: [BANK, WALLET],
  },
  {
    id: 'demo-books',
    name: 'Campus Bookstore',
    kind: 'request',
    token: 'req_demo_books_0001',
    accepted: [WALLET],
    request: { amountMinor: 48000, description: 'Textbook order', reference: 'DEMO-REQ-0001' },
  },
  {
    id: 'demo-print',
    name: 'University Print Shop',
    kind: 'request',
    token: 'req_demo_print_0001',
    accepted: [BANK, WALLET, MOMO],
    request: { amountMinor: 7500, description: 'Printing fee', reference: 'DEMO-REQ-0002' },
  },
];
