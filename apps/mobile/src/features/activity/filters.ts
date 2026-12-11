import { formatAmount } from '@/lib/money';
import { isSameDay } from '@/lib/time';
import type { Transaction } from '@/types/domain';

export const ACTIVITY_FILTERS = [
  'all',
  'received',
  'paid',
  'pending',
  'failed',
] as const;

export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];

export function isActivityFilter(value: unknown): value is ActivityFilter {
  return (
    typeof value === 'string' &&
    (ACTIVITY_FILTERS as readonly string[]).includes(value)
  );
}

export function matchesFilter(tx: Transaction, filter: ActivityFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'received':
      return tx.direction === 'received';
    case 'paid':
      return tx.direction === 'paid';
    case 'pending':
      return tx.status === 'pending';
    case 'failed':
      return tx.status === 'failed' || tx.status === 'expired';
  }
}

/** Matches a name, reference, provider, or the start of the amount ("250" finds 250.00). */
export function matchesSearch(tx: Transaction, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') {
    return true;
  }
  const amount = formatAmount(tx.amountMinor).replace(/,/g, '');
  const amountQuery = q.replace(/,/g, '');

  return (
    tx.counterpartyName.toLowerCase().includes(q) ||
    tx.reference.toLowerCase().includes(q) ||
    tx.providerName.toLowerCase().includes(q) ||
    amount.startsWith(amountQuery)
  );
}

export type DayGroupKey = 'today' | 'yesterday' | 'earlier';

export type DayGroup = {
  key: DayGroupKey;
  items: Transaction[];
};

/** Newest first, split into Today, Yesterday and Earlier. Empty groups are dropped. */
export function groupByDay(
  transactions: Transaction[],
  now: Date = new Date(),
): DayGroup[] {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const groups: Record<DayGroupKey, Transaction[]> = {
    today: [],
    yesterday: [],
    earlier: [],
  };

  const sorted = [...transactions].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  for (const tx of sorted) {
    const created = new Date(tx.createdAt);
    if (isSameDay(created, now)) {
      groups.today.push(tx);
    } else if (isSameDay(created, yesterday)) {
      groups.yesterday.push(tx);
    } else {
      groups.earlier.push(tx);
    }
  }

  return (['today', 'yesterday', 'earlier'] as const)
    .filter((key) => groups[key].length > 0)
    .map((key) => ({ key, items: groups[key] }));
}
