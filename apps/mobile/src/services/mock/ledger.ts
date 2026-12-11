import type { Transaction } from '@/types/domain';

import { recordHistory, store } from './store';

/**
 * Adds an activity row for money received (for example a contribution).
 * Confirmed rows get a confirmation time and a history; pending rows wait.
 */
export function addReceivedTransaction(args: {
  counterpartyName: string;
  amountMinor: number;
  status: 'confirmed' | 'pending' | 'failed';
}): Transaction {
  // Only a connected, turned-on provider can take a payment.
  const provider = store.providers.find((p) => p.status === 'connected');
  if (!provider) {
    throw new Error('no_provider');
  }

  store.counters.transaction += 1;
  const now = new Date().toISOString();
  const transaction: Transaction = {
    id: `tx-${store.counters.transaction}`,
    direction: 'received',
    counterpartyName: args.counterpartyName,
    amountMinor: args.amountMinor,
    currency: 'ETB',
    status: args.status,
    providerName: provider.name,
    createdAt: now,
    reference: `JOP-TEST-${String(store.counters.transaction).padStart(4, '0')}`,
    isTest: true,
    confirmedAt: args.status === 'confirmed' ? now : null,
  };

  store.transactions = [transaction, ...store.transactions];
  recordHistory(transaction.id, { kind: 'initiated', at: now });
  recordHistory(transaction.id, {
    kind: args.status,
    at: now,
    pendingReason: args.status === 'pending' ? 'delayed_confirmation' : null,
  });
  return transaction;
}

/** Settles a pending activity row once the provider reports the final result. */
export function settleTransaction(
  transactionId: string,
  status: 'confirmed' | 'failed',
): void {
  const now = new Date().toISOString();
  store.transactions = store.transactions.map((tx) =>
    tx.id === transactionId
      ? { ...tx, status, confirmedAt: status === 'confirmed' ? now : null }
      : tx,
  );
  recordHistory(transactionId, { kind: status, at: now });
}
