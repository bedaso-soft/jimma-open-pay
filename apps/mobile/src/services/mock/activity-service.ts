import type { ActivityService } from '@/services/types';
import type {
  Transaction,
  TransactionDetail,
  TransactionHistoryEntry,
} from '@/types/domain';

import { delay, providerReferenceFor } from './helpers';
import { store } from './store';

/**
 * Seeded activity has no recorded events, so a short history is derived from
 * the transaction itself. Real transactions keep the events the provider sent.
 */
function derivedHistory(tx: Transaction): TransactionHistoryEntry[] {
  const entries: TransactionHistoryEntry[] = [{ kind: 'initiated', at: tx.createdAt }];
  if (tx.status === 'pending') {
    entries.push({ kind: 'pending', at: tx.createdAt });
  } else if (tx.status === 'confirmed') {
    entries.push({ kind: 'confirmed', at: tx.confirmedAt ?? tx.createdAt });
  } else {
    entries.push({ kind: tx.status, at: tx.createdAt });
  }
  return entries;
}

export const mockActivityService: ActivityService = {
  async listTransactions() {
    await delay(400);
    return [...store.transactions].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  },

  async getTransaction(id) {
    await delay(250);
    const transaction = store.transactions.find((tx) => tx.id === id);
    if (!transaction) {
      throw new Error('not_found');
    }

    const attempt = store.attempts.find((a) => a.transactionId === id);
    const detail: TransactionDetail = {
      transaction,
      history: store.history[id] ?? derivedHistory(transaction),
      providerReference:
        transaction.status === 'confirmed'
          ? providerReferenceFor(transaction.reference)
          : null,
      hasReceipt: transaction.status === 'confirmed',
      attemptId: attempt?.id ?? null,
    };
    return detail;
  },
};
