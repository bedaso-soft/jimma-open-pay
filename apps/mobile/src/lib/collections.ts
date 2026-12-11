/**
 * Pure rules for Care Funds and Iqubs. No storage and no screens, so the same
 * rules can move to the backend unchanged and be tested on their own.
 */
import { startOfDay } from '@/lib/time';
import type {
  CareFundSummary,
  Collection,
  Contribution,
  Contributor,
  CycleSummary,
  MemberCycleStatus,
} from '@/types/domain';

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Adds whole months, keeping the day when possible (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: Date, months: number): Date {
  const year = date.getFullYear();
  const month = date.getMonth() + months;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(date.getDate(), lastDay));
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

/** The date contributions are due for cycle n (1-based). */
export function cycleDate(
  collection: Pick<Collection, 'startDate' | 'frequency'>,
  cycle: number,
): Date {
  if (!collection.startDate || !collection.frequency) {
    throw new Error('not_an_iqub');
  }
  // Always counted from the first date, so month lengths never drift.
  const start = startOfDay(new Date(collection.startDate));
  switch (collection.frequency) {
    case 'weekly':
      return addDays(start, 7 * (cycle - 1));
    case 'biweekly':
      return addDays(start, 14 * (cycle - 1));
    case 'monthly':
      return addMonths(start, cycle - 1);
  }
}

/** The latest cycle whose date has arrived; cycle 1 while the start is still ahead. */
export function currentCycleNumber(
  collection: Pick<Collection, 'startDate' | 'frequency'>,
  cycleCount: number,
  now: Date,
): number | null {
  if (cycleCount <= 0) {
    return null;
  }
  let current = 1;
  for (let n = 2; n <= cycleCount; n += 1) {
    if (cycleDate(collection, n).getTime() <= now.getTime()) {
      current = n;
    } else {
      break;
    }
  }
  return current;
}

/**
 * paid > pending > late > failed > due.
 * "Late" starts after the due day ends and the member has not paid.
 */
export function memberCycleStatus(
  contributorId: string,
  cycle: number,
  contributions: Contribution[],
  dueDate: Date,
  now: Date,
): MemberCycleStatus {
  const mine = contributions.filter(
    (c) => c.contributorId === contributorId && c.cycle === cycle,
  );
  if (mine.some((c) => c.status === 'confirmed')) {
    return 'paid';
  }
  if (mine.some((c) => c.status === 'pending')) {
    return 'pending';
  }
  if (now.getTime() > endOfDay(dueDate).getTime()) {
    return 'late';
  }
  if (mine.some((c) => c.status === 'failed')) {
    return 'failed';
  }
  return 'due';
}

export function buildCycleSummary(args: {
  collection: Collection;
  members: Contributor[];
  contributions: Contribution[];
  cycle: number;
  currentCycle: number | null;
  payoutRecordedAt: string | null;
  now: Date;
}): CycleSummary {
  const { collection, members, contributions, cycle, now } = args;
  const dueDate = cycleDate(collection, cycle);
  const perMember = collection.contributionMinor ?? 0;

  const counts = { paid: 0, pending: 0, late: 0, failed: 0, due: 0 };
  for (const member of members) {
    counts[memberCycleStatus(member.id, cycle, contributions, dueDate, now)] += 1;
  }

  // Only confirmed payments matched to a member count as collected.
  const memberIds = new Set(members.map((m) => m.id));
  const collectedMinor = contributions
    .filter(
      (c) =>
        c.cycle === cycle &&
        c.status === 'confirmed' &&
        c.contributorId !== null &&
        memberIds.has(c.contributorId),
    )
    .reduce((sum, c) => sum + c.amountMinor, 0);

  return {
    cycle,
    dueDate: dueDate.toISOString(),
    recipientName: members[cycle - 1]?.name ?? null,
    memberCount: members.length,
    expectedMinor: perMember * members.length,
    collectedMinor,
    paidCount: counts.paid,
    pendingCount: counts.pending,
    lateCount: counts.late,
    failedCount: counts.failed,
    dueCount: counts.due,
    payoutRecordedAt: args.payoutRecordedAt,
    isCurrent: cycle === args.currentCycle,
  };
}

export function careFundSummary(
  collection: Pick<Collection, 'targetMinor'>,
  contributions: Contribution[],
): CareFundSummary {
  const confirmed = contributions.filter((c) => c.status === 'confirmed');
  const pending = contributions.filter((c) => c.status === 'pending');
  const confirmedMinor = confirmed.reduce((sum, c) => sum + c.amountMinor, 0);
  const target = collection.targetMinor;

  return {
    confirmedMinor,
    confirmedCount: confirmed.length,
    contributorCount: new Set(confirmed.map((c) => c.contributorPhone)).size,
    pendingMinor: pending.reduce((sum, c) => sum + c.amountMinor, 0),
    pendingCount: pending.length,
    failedCount: contributions.filter((c) => c.status === 'failed').length,
    targetMinor: target,
    remainingMinor: target === null ? null : Math.max(0, target - confirmedMinor),
    progressPercent:
      target === null ? null : Math.min(100, Math.floor((confirmedMinor * 100) / target)),
    reached: target !== null && confirmedMinor >= target,
  };
}
