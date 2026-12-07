import type { TestToolsService } from '@/services/types';
import type { Transaction } from '@/types/domain';

import { delay, withDerivedStatus } from './helpers';
import { store } from './store';

export const mockTestTools: TestToolsService = {
  async simulateCustomerPayment(requestId) {
    await delay(900); // pretend the provider is processing

    const raw = store.requests.find((r) => r.id === requestId);
    if (!raw) {
      throw new Error('not_found');
    }
    // A request can only be paid once, and never after it expired or was cancelled.
    if (withDerivedStatus(raw).status !== 'pending') {
      throw new Error('conflict');
    }
    // Only a connected, turned-on provider can take a payment.
    const provider = store.providers.find((p) => p.status === 'connected');
    if (!provider) {
      throw new Error('no_provider');
    }

    store.counters.transaction += 1;
    const transaction: Transaction = {
      id: `tx-${store.counters.transaction}`,
      direction: 'received',
      counterpartyName: 'Guest payer',
      amountMinor: raw.amountMinor,
      currency: raw.currency,
      status: 'confirmed',
      providerName: provider.name,
      createdAt: new Date().toISOString(),
      reference: `JOP-TEST-${String(store.counters.transaction).padStart(4, '0')}`,
      isTest: true,
    };

    store.transactions = [transaction, ...store.transactions];
    store.requests = store.requests.map((r) =>
      r.id === requestId
        ? { ...r, status: 'paid', transactionId: transaction.id }
        : r,
    );
  },
};
