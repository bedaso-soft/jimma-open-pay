#!/usr/bin/env bash
# Jimma Open Pay, A2 part 1: Collections (Care Fund and Iqub).
# Run from ~/jimma-open-pay/apps/mobile :   bash apply-a2-collections.sh
# Your whole src/ folder is copied to .jop-backup-a2-collections/ before anything changes.
set -euo pipefail

if [ ! -f package.json ] || [ ! -f "src/app/transaction/[id].tsx" ]; then
  echo "Run this from apps/mobile, after the Activity step (apply-a1-activity.sh) has been applied." >&2
  exit 1
fi

if [ -d ".jop-backup-a2-collections" ]; then
  echo "Backup folder .jop-backup-a2-collections already exists. Remove or rename it, then run again." >&2
  exit 1
fi

mkdir -p .jop-backup-a2-collections
cp -r src .jop-backup-a2-collections/src

write_file() {
  mkdir -p "$(dirname "$1")"
}

write_file "src/types/domain.ts"
cat > "src/types/domain.ts" <<'__JOP_EOF__'
/**
 * Domain types for the mobile app. Later these move into @jop/shared so the
 * mobile app, the web app and the API all use the same definitions.
 * Money is always an integer in minor units (see lib/money.ts).
 */
import type { CurrencyCode } from '@/lib/money';

export type PaymentStatus =
  | 'confirmed'
  | 'pending'
  | 'failed'
  | 'expired'
  | 'reversed';

export type WorkspaceKind = 'personal' | 'business';

export type WorkspaceRole =
  | 'owner'
  | 'admin'
  | 'cashier'
  | 'collector'
  | 'viewer';

export type UserProfile = {
  id: string;
  fullName: string;
};

export type Workspace = {
  id: string;
  name: string;
  kind: WorkspaceKind;
  role: WorkspaceRole;
};

export type TransactionDirection = 'received' | 'paid';

export type Transaction = {
  id: string;
  direction: TransactionDirection;
  counterpartyName: string;
  amountMinor: number;
  currency: CurrencyCode;
  status: PaymentStatus;
  providerName: string;
  /** ISO timestamp (UTC). */
  createdAt: string;
  reference: string;
  /** True for simulated transactions. They must always be labeled TEST. */
  isTest: boolean;
  /** Set when the provider's confirmation has been verified. */
  confirmedAt?: string | null;
};

export type ProviderStatus =
  | 'connected'
  | 'action_required'
  | 'disabled'
  | 'unavailable';

export type ProviderConnection = {
  id: string;
  name: string;
  status: ProviderStatus;
  isTest: boolean;
};

export type HomeSummary = {
  /** Confirmed payments only. Pending is never added into this total. */
  confirmedMinor: number;
  confirmedCount: number;
  pendingMinor: number;
  pendingCount: number;
  currency: CurrencyCode;
};

export type DailyTotal = {
  /** ISO timestamp for the start of that local day. */
  dateISO: string;
  confirmedMinor: number;
};

/** A provider the workspace could still connect (shown under "Available"). */
export type AvailableProvider = {
  id: string;
  name: string;
};

export type PaymentRequestStatus = 'pending' | 'paid' | 'expired' | 'cancelled';

export type PaymentRequest = {
  id: string;
  /** Opaque token used in the QR and link. It holds no amount or account data. */
  token: string;
  /** System reference shown to both sides, for example JOP-REQ-0001. */
  reference: string;
  /** Optional order or invoice number typed by the receiver. */
  orderReference: string;
  description: string;
  amountMinor: number;
  currency: CurrencyCode;
  status: PaymentRequestStatus;
  createdAt: string;
  expiresAt: string;
  /** Set once the request has been paid by a confirmed transaction. */
  transactionId: string | null;
  isTest: boolean;
};

/** The reusable QR that identifies the receiver. It never carries an amount. */
export type StaticQr = {
  token: string;
  receiverName: string;
  active: boolean;
};

// ---------- Paying (the payer side) ----------

export type AttemptStatus = 'processing' | 'pending' | 'confirmed' | 'failed';

export type PendingReason = 'delayed_confirmation' | 'provider_timeout';

/** One try at paying with one provider. A request can have several attempts. */
export type PaymentAttempt = {
  id: string;
  status: AttemptStatus;
  pendingReason: PendingReason | null;
  receiverName: string;
  amountMinor: number;
  currency: CurrencyCode;
  providerName: string;
  /** The activity row that mirrors this attempt. */
  transactionId: string;
  createdAt: string;
  isTest: boolean;
  /** Test info: the provider sent the same confirmation twice and one was ignored. */
  duplicateCallbackIgnored: boolean;
};

export type PayProvider = {
  id: string;
  name: string;
  isTest: boolean;
};

/** What a scanned QR or link resolves to, as reported by the server. */
export type PayTarget = {
  kind: 'receiver' | 'request';
  token: string;
  receiverName: string;
  /** Only the methods this receiver accepts right now. */
  acceptedProviders: PayProvider[];
  /** Present only for a fixed-amount payment request. */
  request: {
    amountMinor: number;
    currency: CurrencyCode;
    description: string;
    reference: string;
    expiresAt: string;
  } | null;
};

export type DemoReceiver = {
  id: string;
  name: string;
  kind: 'receiver' | 'request';
  token: string;
  /** Fixed amount for a request, null when the payer enters the amount. */
  amountMinor: number | null;
  paid: boolean;
};

/** Test only: how the simulated provider should behave. */
export type PaymentScenario =
  | 'success'
  | 'delayed'
  | 'failed'
  | 'timeout'
  | 'duplicate';

export type Receipt = {
  id: string;
  reference: string;
  transactionId: string;
  direction: TransactionDirection;
  counterpartyName: string;
  amountMinor: number;
  currency: CurrencyCode;
  providerName: string;
  providerReference: string;
  confirmedAt: string;
  isTest: boolean;
};

// ---------- Activity ----------

export type TransactionHistoryKind =
  | 'initiated'
  | 'pending'
  | 'confirmed'
  | 'failed'
  | 'expired'
  | 'reversed';

export type TransactionHistoryEntry = {
  kind: TransactionHistoryKind;
  /** ISO timestamp (UTC). */
  at: string;
  /** Why a payment is pending, when the provider reported a reason. */
  pendingReason?: PendingReason | null;
};

export type TransactionDetail = {
  transaction: Transaction;
  history: TransactionHistoryEntry[];
  /** Only exists once the provider has confirmed the payment. */
  providerReference: string | null;
  hasReceipt: boolean;
  /** The payment attempt behind a payment you made, so its status can be checked. */
  attemptId: string | null;
};

// ---------- Collections (Care Fund and Iqub) ----------

export type CollectionKind = 'care_fund' | 'iqub';

export type IqubFrequency = 'weekly' | 'biweekly' | 'monthly';

export type Collection = {
  id: string;
  kind: CollectionKind;
  name: string;
  description: string;
  /** Opaque token used in the contribution link and QR. */
  token: string;
  createdAt: string;
  isTest: boolean;
  /** Care Fund: optional goal. */
  targetMinor: number | null;
  /** Iqub: the fixed amount every member pays each cycle. */
  contributionMinor: number | null;
  frequency: IqubFrequency | null;
  /** Iqub: date of the first cycle (ISO, start of that day). */
  startDate: string | null;
};

export type Contributor = {
  id: string;
  name: string;
  /** Normalized Ethiopian number, +251XXXXXXXXX. */
  phone: string;
};

export type ContributionStatus = 'confirmed' | 'pending' | 'failed' | 'reversed';

export type Contribution = {
  id: string;
  /** null means unassigned: the payer could not be matched to a member. */
  contributorId: string | null;
  contributorName: string;
  contributorPhone: string;
  /** Iqub cycle number; null for a Care Fund. */
  cycle: number | null;
  amountMinor: number;
  currency: CurrencyCode;
  status: ContributionStatus;
  createdAt: string;
};

export type MemberCycleStatus = 'paid' | 'pending' | 'late' | 'failed' | 'due';

export type MemberCycleRow = {
  contributor: Contributor;
  status: MemberCycleStatus;
  /** The member's pending payment this cycle, if any. Used by the test tools. */
  pendingContributionId: string | null;
};

export type CycleSummary = {
  cycle: number;
  /** ISO, start of the day contributions are due. */
  dueDate: string;
  /** Who receives the pot this cycle (order of joining). */
  recipientName: string | null;
  memberCount: number;
  expectedMinor: number;
  /** Confirmed payments matched to members only. */
  collectedMinor: number;
  paidCount: number;
  pendingCount: number;
  lateCount: number;
  failedCount: number;
  dueCount: number;
  /** When the organizer recorded handing over the pot. No money moves in the app. */
  payoutRecordedAt: string | null;
  isCurrent: boolean;
};

export type CareFundSummary = {
  /** Confirmed contributions only. */
  confirmedMinor: number;
  confirmedCount: number;
  /** Different people (by phone) who have a confirmed contribution. */
  contributorCount: number;
  pendingMinor: number;
  pendingCount: number;
  failedCount: number;
  targetMinor: number | null;
  remainingMinor: number | null;
  /** Whole number 0 to 100, or null when there is no target. */
  progressPercent: number | null;
  reached: boolean;
};

export type CollectionListItem = {
  collection: Collection;
  careFund: {
    confirmedMinor: number;
    targetMinor: number | null;
    progressPercent: number | null;
  } | null;
  iqub: {
    cycle: number | null;
    cycleCount: number;
    paidCount: number;
    memberCount: number;
  } | null;
};

export type CareFundDetail = {
  kind: 'care_fund';
  collection: Collection;
  summary: CareFundSummary;
  contributions: Contribution[];
  canManage: boolean;
};

export type IqubDetail = {
  kind: 'iqub';
  collection: Collection;
  cycleCount: number;
  /** Null until the first member is added. */
  cycle: CycleSummary | null;
  members: MemberCycleRow[];
  /** Current and past cycles, newest first. */
  cycles: CycleSummary[];
  /** Payments that could not be matched to a member. */
  unassigned: Contribution[];
  canManage: boolean;
};

export type CollectionDetail = CareFundDetail | IqubDetail;
__JOP_EOF__

write_file "src/lib/limits.ts"
cat > "src/lib/limits.ts" <<'__JOP_EOF__'
// Client-side limits used for quick feedback in forms. The server enforces
// the real limits and always has the final say.
export const MAX_REQUEST_MINOR = 10_000_000; // ETB 100,000.00
export const EXPIRY_OPTIONS_MINUTES = [15, 60, 1440, 10080] as const;
export const DEFAULT_EXPIRY_MINUTES = 60;
export const MAX_DESCRIPTION_LENGTH = 100;
export const MAX_ORDER_REFERENCE_LENGTH = 40;
export const MAX_PAYMENT_MINOR = 10_000_000; // ETB 100,000.00
export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 60;
export const MAX_COLLECTION_DESCRIPTION_LENGTH = 200;
export const MAX_IQUB_MEMBERS = 50;
export const IQUB_START_OFFSET_DAYS = [0, 7, 14, 30] as const;
__JOP_EOF__

write_file "src/lib/time.ts"
cat > "src/lib/time.ts" <<'__JOP_EOF__'
import type { TFunction } from 'i18next';

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** "Just now", "12 min ago", "3 h ago", "Yesterday", or a short date. */
export function formatRelativeTime(
  iso: string,
  t: TFunction,
  now: Date = new Date(),
): string {
  const then = new Date(iso);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);

  if (minutes < 1) {
    return t('time.justNow');
  }
  if (minutes < 60) {
    return t('time.minutesAgo', { value: minutes });
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24 && isSameDay(then, now)) {
    return t('time.hoursAgo', { value: hours });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(then, yesterday)) {
    return t('time.yesterday');
  }

  return then.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 90_000 -> "01:30", 3_900_000 -> "1h 05m", 200_000_000 -> "2d 7h". */
export function formatRemaining(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${pad2(minutes)}m`;
  }
  return `${pad2(minutes)}:${pad2(seconds)}`;
}

/** "7 Dec 2026 · 14:05" in the device's language and clock style. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const time = date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${day} · ${time}`;
}

/** "7 Dec 2026" in the device's language. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
__JOP_EOF__

write_file "src/lib/payment-links.ts"
cat > "src/lib/payment-links.ts" <<'__JOP_EOF__'
/**
 * Payment links and QR contents.
 *
 * A QR or link carries only an opaque token that the server resolves. It never
 * contains an amount for a static QR, and never any account number, password
 * or provider credential.
 *
 * Until the web payment page exists, links use the app's own scheme. Later the
 * base becomes the public web address, so guests without the app can pay too.
 */
export const PAYMENT_LINK_BASE = 'jimmaopenpay://pay';

export function buildReceiverLink(token: string): string {
  return `${PAYMENT_LINK_BASE}/r/${token}`;
}

export function buildRequestLink(token: string): string {
  return `${PAYMENT_LINK_BASE}/q/${token}`;
}

export function buildCollectionLink(token: string): string {
  return `${PAYMENT_LINK_BASE}/c/${token}`;
}

export type ParsedPaymentLink = {
  type: 'receiver' | 'request' | 'collection';
  token: string;
};

const LINK_PATTERN = /^jimmaopenpay:\/\/pay\/(r|q|c)\/([A-Za-z0-9_-]{8,64})$/;

/** Returns null for anything that is not a valid Jimma Open Pay link. */
export function parsePaymentLink(input: string): ParsedPaymentLink | null {
  const match = LINK_PATTERN.exec(input.trim());
  if (!match) {
    return null;
  }
  return {
    type: match[1] === 'r' ? 'receiver' : match[1] === 'q' ? 'request' : 'collection',
    token: match[2] ?? '',
  };
}
__JOP_EOF__

write_file "src/lib/phone.ts"
cat > "src/lib/phone.ts" <<'__JOP_EOF__'
/**
 * Normalizes an Ethiopian mobile number to +251XXXXXXXXX, or returns null.
 * Accepts 09…, 07…, 9…, 2519…, +2519… and ignores spaces and dashes.
 */
export function normalizeEthiopianPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, '');
  let national: string | null = null;

  if (/^\+251[79]\d{8}$/.test(digits)) {
    national = digits.slice(4);
  } else if (/^251[79]\d{8}$/.test(digits)) {
    national = digits.slice(3);
  } else if (/^0[79]\d{8}$/.test(digits)) {
    national = digits.slice(1);
  } else if (/^[79]\d{8}$/.test(digits)) {
    national = digits;
  }

  return national ? `+251${national}` : null;
}

/** "+251912345678" -> "+251 91 234 5678" */
export function formatPhone(normalized: string): string {
  const national = normalized.replace(/^\+251/, '');
  if (national.length !== 9) {
    return normalized;
  }
  return `+251 ${national.slice(0, 2)} ${national.slice(2, 5)} ${national.slice(5)}`;
}
__JOP_EOF__

write_file "src/lib/collections.ts"
cat > "src/lib/collections.ts" <<'__JOP_EOF__'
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
__JOP_EOF__

write_file "src/i18n/locales/en.ts"
cat > "src/i18n/locales/en.ts" <<'__JOP_EOF__'
export const en = {
  common: {
    loading: 'Loading…',
    retry: 'Try again',
    seeAll: 'See all',
    comingSoon: 'Soon',
    back: 'Back',
    cancel: 'Cancel',
  },
  tabs: {
    home: 'Home',
    payments: 'Payments',
    activity: 'Activity',
    profile: 'Profile',
  },
  status: {
    confirmed: 'Confirmed',
    pending: 'Pending',
    failed: 'Failed',
    expired: 'Expired',
    reversed: 'Reversed',
    cancelled: 'Cancelled',
    late: 'Late',
    due: 'Due',
  },
  providerStatus: {
    connected: 'Connected',
    action_required: 'Action required',
    disabled: 'Disabled',
    unavailable: 'Unavailable',
  },
  time: {
    justNow: 'Just now',
    minutesAgo: '{{value}} min ago',
    hoursAgo: '{{value}} h ago',
    yesterday: 'Yesterday',
  },
  weekdays: {
    '0': 'Sun',
    '1': 'Mon',
    '2': 'Tue',
    '3': 'Wed',
    '4': 'Thu',
    '5': 'Fri',
    '6': 'Sat',
  },
  test: {
    badge: 'TEST',
    banner: 'Test mode: simulated data, not real payments.',
  },
  home: {
    greeting: 'Hello,',
    notifications: 'Notifications',
    collectedToday: 'Collected today',
    paymentsConfirmed: '{{value}} confirmed payments',
    pendingLabel: 'Pending, not counted above',
    pendingCount: '{{value}} waiting',
    needsAttention: 'Needs attention',
    pendingBody:
      '{{value}} payments are still pending. Do not release goods until they are confirmed.',
    quickActions: 'Quick actions',
    pay: 'Pay',
    receive: 'Receive',
    request: 'Request',
    collections: 'Collections',
    recentActivity: 'Recent activity',
    noActivityTitle: 'No activity yet',
    noActivityBody: 'Payments will appear here as soon as they arrive.',
    paymentMethods: 'Payment methods',
    noProviders: 'No payment methods connected yet.',
    lastSevenDays: 'Last 7 days',
    lastSevenDaysHint: 'Confirmed payments per day',
    errorTitle: 'Something went wrong',
    errorBody: 'We could not load your dashboard.',
  },
  payments: {
    title: 'Payments',
    subtitle: 'Pay, receive and manage how you get paid.',
    pay: 'Pay',
    payBody: 'Scan a QR code or open a link to pay a receiver.',
    receive: 'Receive',
    receiveBody: 'Show your QR code or share a payment link.',
    request: 'Request a payment',
    requestBody: 'Ask for a specific amount, with an expiry time.',
    collections: 'Collections',
    collectionsBody: 'Care Fund and Iqub contributions.',
    providers: 'Payment methods',
    providersBody: 'Connect and manage the providers customers can pay with.',
  },
  providers: {
    title: 'Payment methods',
    intro: 'Customers can only pay with methods that are connected and turned on.',
    connected: 'Connected methods',
    available: 'Available to add',
    noneAvailable: 'Every available method is already added.',
    connect: 'Connect',
    finishSetup: 'Finish setup',
    note: 'These are simulated providers for testing. Real banks and wallets need each provider’s approval and credentials, which stay on the server and never in this app.',
    readOnly: 'Only owners and admins can change payment methods.',
    loadError: 'We could not load your payment methods.',
    actionError: 'That did not work. Please try again.',
  },
  receive: {
    title: 'Receive',
    staticTitle: 'Your payment QR',
    staticHint:
      'Customers scan this code, then enter the amount. The code never contains an amount or any account details.',
    scanToPay: 'Scan to pay',
    fullScreen: 'Show full screen',
    share: 'Share',
    copyLink: 'Copy link',
    copied: 'Copied',
    qrOffTitle: 'This QR is turned off',
    qrOffBody: 'Customers cannot pay with it until you turn it back on.',
    manageQr: 'Manage QR',
    rotate: 'Replace QR',
    rotateConfirmTitle: 'Replace this QR?',
    rotateConfirmBody:
      'The current QR stops working immediately. Any printed copies will need to be replaced.',
    turnOff: 'Turn off QR',
    turnOffConfirmTitle: 'Turn off this QR?',
    turnOffConfirmBody: 'Customers who scan it will see that it is not active.',
    turnOn: 'Turn on QR',
    requests: 'Payment requests',
    newRequest: 'New',
    noRequestsTitle: 'No requests yet',
    noRequestsBody: 'Create a request to charge a specific amount.',
    createTitle: 'New payment request',
    amount: 'Amount',
    description: 'Description',
    descriptionPlaceholder: 'For example: Lunch order',
    orderReference: 'Order or invoice number',
    optional: 'optional',
    expiry: 'Expires after',
    expiry15: '15 minutes',
    expiry60: '1 hour',
    expiry1440: '24 hours',
    expiry10080: '7 days',
    create: 'Create request',
    requestTitle: 'Payment request',
    reference: 'Reference',
    orderNumber: 'Order number',
    expiresIn: 'Expires in',
    expiredNote: 'This request has expired and can no longer be paid.',
    paidNote: 'This request has been paid.',
    cancelledNote: 'This request was cancelled.',
    cancelRequest: 'Cancel request',
    cancelConfirmTitle: 'Cancel this request?',
    cancelConfirmBody: 'Customers will no longer be able to pay it.',
    keepRequest: 'Keep it',
    testToolsTitle: 'Test tools',
    testToolsBody:
      'Simulate a customer paying this request. This creates a simulated, confirmed transaction.',
    simulate: 'Simulate customer payment',
    shareStatic: '{{name}}: pay with Jimma Open Pay.',
    shareRequest: 'Please pay {{amount}} with Jimma Open Pay.',
    status: {
      paid: 'Paid',
    },
    errors: {
      amountRequired: 'Enter an amount greater than zero.',
      amountTooLarge: 'This amount is above the allowed limit.',
      forbidden: 'You do not have permission to do this.',
      failed: 'That did not work. Please try again.',
      loadFailed: 'We could not load this screen.',
    },
  },
  pay: {
    title: 'Pay',
    scanHint: 'Point the camera at a Jimma Open Pay QR code.',
    cameraNeededTitle: 'Camera access needed',
    cameraNeededBody:
      'Allow the camera to scan QR codes. You can also paste a link below.',
    allowCamera: 'Allow camera',
    openSettings: 'Open settings',
    pasteTitle: 'Or paste a payment link',
    pasteLabel: 'Payment link',
    pastePlaceholder: 'jimmaopenpay://pay/…',
    continue: 'Continue',
    demoTitle: 'Try a demo receiver',
    demoBody: 'Simulated receivers for testing the Pay flow.',
    demoAnyAmount: 'You enter the amount',
    demoFixed: 'Fixed amount: {{amount}}',
    demoPaid: 'Already paid',
    invalidCode: 'This is not a Jimma Open Pay code.',
    collectionLater:
      'Contribution links are paid through the web payment page. They cannot be paid in this app yet.',
    confirmTitle: 'Confirm payment',
    payTo: 'Pay to',
    amount: 'Amount',
    fixedAmount: 'Set by the receiver. It cannot be changed.',
    expiresIn: 'Request expires in',
    reference: 'Reference',
    method: 'Payment method',
    chooseMethod: 'Choose how you want to pay',
    noMethods: 'This receiver has no payment methods available right now.',
    reviewTitle: 'Review',
    summaryTo: 'To',
    summaryMethod: 'Method',
    summaryAmount: 'Amount',
    payButton: 'Pay {{amount}}',
    scenarioTitle: 'Test scenario',
    scenarioBody: 'Choose how the simulated provider should respond.',
    scenario: {
      success: 'Success',
      delayed: 'Delayed',
      failed: 'Failed',
      timeout: 'Timeout',
      duplicate: 'Duplicate callback',
    },
    scenarioHint: {
      success: 'Confirms after a short wait.',
      delayed: 'Stays pending for a few seconds, then confirms.',
      failed: 'The provider declines the payment.',
      timeout:
        'The provider does not answer. We keep checking and find the result later, with no second charge.',
      duplicate:
        'Confirms, and the provider sends the same confirmation twice. Only one is applied.',
    },
    errors: {
      not_found: 'This code is not valid anymore.',
      invalid: 'This code is not valid anymore.',
      inactive: 'This QR is not active.',
      expired: 'This payment request has expired.',
      paid: 'This payment request has already been paid.',
      cancelled: 'This payment request was cancelled.',
      own_receiver:
        'This is your own code. Ask someone else to pay it, or use the test tools on the request.',
      amountRequired: 'Enter an amount greater than zero.',
      amountTooLarge: 'This amount is above the allowed limit.',
      invalid_amount: 'This amount is above the allowed limit.',
      provider_not_accepted: 'The receiver does not accept that payment method.',
      attempt_in_progress:
        'A payment for this request is already in progress. Check its status instead of paying again.',
      idempotency_conflict: 'This payment changed. Please review it and try again.',
      failed: 'That did not work. Please try again.',
    },
    status: {
      processingTitle: 'Verifying with your provider…',
      processingBody: 'Please wait. Do not close the app or pay again.',
      pendingTitle: 'Payment pending',
      pendingDelayed:
        'Your provider is taking longer than usual to confirm. We are still checking. Do not pay again.',
      pendingTimeout:
        'We did not get an answer from your provider. We are still checking. Do not pay again.',
      confirmedTitle: 'Payment confirmed',
      confirmedBody: 'The provider confirmed this payment.',
      failedTitle: 'Payment failed',
      failedBody: 'The provider reported that this payment did not go through.',
      checkAgain: 'Check again',
      viewReceipt: 'View receipt',
      done: 'Done',
      tryAgain: 'Try again',
      backHome: 'Back to Home',
      duplicateNote:
        'Test note: the provider sent the same confirmation twice. Only one was applied, so this was charged once.',
    },
  },
  receipt: {
    title: 'Receipt',
    paidTo: 'Paid to',
    receivedFrom: 'Received from',
    amount: 'Amount',
    method: 'Payment method',
    providerReference: 'Provider reference',
    receiptNumber: 'Receipt number',
    transaction: 'Transaction',
    date: 'Date and time',
    share: 'Share receipt',
    shareText: 'Receipt {{reference}}: {{amount}} {{direction}} {{name}} on {{date}}.',
    sharePaid: 'paid to',
    shareReceived: 'received from',
    view: 'View receipt',
    onlyConfirmed: 'Receipts are only issued for confirmed payments.',
    loadFailed: 'We could not load this receipt.',
  },
  activity: {
    title: 'Activity',
    searchLabel: 'Search',
    searchPlaceholder: 'Name, reference or amount',
    filter: {
      all: 'All',
      received: 'Received',
      paid: 'Paid',
      pending: 'Pending',
      failed: 'Failed',
    },
    group: {
      today: 'Today',
      yesterday: 'Yesterday',
      earlier: 'Earlier',
    },
    emptyTitle: 'No activity yet',
    emptyBody: 'Payments you send and receive will appear here.',
    noResultsTitle: 'Nothing matches',
    noResultsBody: 'Try a different search or filter.',
    clearFilters: 'Clear filters',
    loadError: 'We could not load this information.',
    detailTitle: 'Transaction',
    reference: 'Reference',
    method: 'Payment method',
    providerReference: 'Provider reference',
    started: 'Started',
    confirmedAt: 'Confirmed',
    history: 'Status history',
    historyKind: {
      initiated: 'Payment started',
      pending: 'Waiting for the provider',
      confirmed: 'Confirmed by the provider',
      failed: 'Failed',
      expired: 'Expired',
      reversed: 'Reversed',
    },
    pendingReason: {
      delayed_confirmation: 'The provider is slow to confirm.',
      provider_timeout: 'The provider did not answer.',
    },
    note: {
      pendingReceived:
        'This payment has not been verified yet. Do not release goods or treat it as paid.',
      pendingPaid: 'We are still checking with your provider. Do not pay again.',
      failed: 'The provider reported that this payment did not go through.',
      expired: 'This request expired before it was paid.',
      reversed: 'This payment was reversed.',
    },
    checkStatus: 'Check status',
    noReceiptYet: 'A receipt is issued once the payment is confirmed.',
  },
  collections: {
    title: 'Collections',
    loadError: 'We could not load your collections.',
    newCollection: 'New collection',
    emptyTitle: 'No collections yet',
    emptyBody:
      'Create a Care Fund to raise money for a cause, or an Iqub for a savings group.',
    kind: {
      care_fund: 'Care Fund',
      iqub: 'Iqub',
    },
    kindHint: {
      care_fund:
        'Raise money for a cause. Anyone with the link can contribute. Only confirmed payments count.',
      iqub: 'A savings group. Every member pays the same amount each cycle, and the pot goes to one member in turn.',
    },
    cardCareFund: '{{amount}} of {{target}} · {{percent}}%',
    cardCareFundNoTarget: '{{amount}} collected',
    cardIqub: 'Cycle {{cycle}} of {{count}} · {{paid}}/{{members}} paid',
    cardIqubEmpty: 'No members yet',
    create: {
      title: 'New collection',
      name: 'Name',
      namePlaceholderCareFund: 'For example: Hospital fund',
      namePlaceholderIqub: 'For example: Family Iqub',
      description: 'Description',
      optional: 'optional',
      target: 'Target amount',
      targetHint: 'Leave empty if there is no goal.',
      contribution: 'Amount each member pays per cycle',
      frequency: 'How often',
      frequencyOptions: {
        weekly: 'Weekly',
        biweekly: 'Every 2 weeks',
        monthly: 'Monthly',
      },
      start: 'First cycle starts',
      startOptions: {
        d0: 'Today',
        d7: 'In 1 week',
        d14: 'In 2 weeks',
        d30: 'In 1 month',
      },
      submit: 'Create',
    },
    detail: {
      contributionLink: 'Contribution link',
      shareMessage: '{{name}}: contribute with Jimma Open Pay.',
      linkNote:
        'Guests will pay through the web payment page, which comes with the web app. For now this link is for testing.',
    },
    careFund: {
      confirmedSoFar: 'Confirmed so far',
      percentOfGoal: '{{percent}}% of the goal',
      goal: 'Goal {{target}}',
      goalReached: 'Goal reached',
      remaining: '{{amount}} still needed',
      contributors: '{{count}} contributors',
      pendingNote:
        '{{amount}} is pending ({{count}}). It is not counted until it is confirmed.',
      failedNote: '{{count}} failed contributions are not counted.',
      contributions: 'Contributions',
      noContributions: 'No contributions yet.',
    },
    iqub: {
      cycleTitle: 'Cycle {{cycle}} of {{count}}',
      due: 'Due {{date}}',
      potGoesTo: 'The pot goes to {{name}}',
      collected: '{{collected}} of {{expected}} collected',
      noMembersTitle: 'Add your first member',
      noMembersBody:
        'Cycles start once the group has members. Each member pays {{amount}} every cycle.',
      members: 'Members',
      addMember: 'Add a member',
      memberName: 'Full name',
      memberPhone: 'Phone number',
      memberPhoneHint: 'Example: 0912345678',
      add: 'Add member',
      unassigned: 'Unassigned payments',
      unassignedBody:
        'These payments came from a number that is not a member. Match each one to the right member.',
      assign: 'Assign',
      assignTitle: 'Assign to a member',
      assignBody: 'Choose who made this payment.',
      cycles: 'Cycles',
      cycleRow: 'Cycle {{cycle}}',
      paidOf: '{{paid}} of {{total}} paid',
      payoutRecorded: 'Pot handed over',
      recordPayout: 'Record payout',
      payoutTitle: 'Record payout for cycle {{cycle}}?',
      payoutBody:
        'This only records that the pot was handed over. Jimma Open Pay does not move this money.',
      payoutConfirm: 'Record payout',
    },
    status: {
      paid: 'Paid',
    },
    test: {
      title: 'Test tools',
      body: 'Simulate contributions from a simulated provider. Everything created is marked TEST.',
      who: 'Contributor',
      amount: 'Amount',
      simulatePaid: 'Simulate paid',
      simulatePending: 'Simulate pending',
      simulateFailed: 'Simulate failed',
      settlePending: 'Confirm the pending payment',
      failPending: 'Fail the pending payment',
      unknownPayer: 'Simulate a payment from an unknown number',
    },
    errors: {
      invalid_name: 'Enter a name between 2 and 60 characters.',
      invalid_text: 'That text is too long.',
      invalid_amount: 'Enter an amount greater than zero, within the limit.',
      invalid_phone: 'Enter a valid Ethiopian mobile number, for example 0912345678.',
      duplicate_member: 'This phone number is already a member.',
      too_many_members: 'This Iqub has reached the member limit.',
      invalid_frequency: 'Choose how often the cycles repeat.',
      invalid_start: 'Choose when the first cycle starts.',
      invalid_cycle: 'That cycle cannot be changed.',
      no_members: 'Add a member first.',
      not_an_iqub: 'This only works for an Iqub.',
      conflict: 'That is no longer possible. The screen has been refreshed.',
      not_found: 'This item could not be found.',
      forbidden: 'You do not have permission to do this.',
      no_provider: 'No payment method is turned on. Turn one on in Payment methods.',
      failed: 'That did not work. Please try again.',
    },
  },
  direction: {
    received: 'Received',
    paid: 'Paid',
  },
};
__JOP_EOF__

write_file "src/i18n/locales/om.ts"
cat > "src/i18n/locales/om.ts" <<'__JOP_EOF__'
import type { en } from './en';

// DRAFT Afaan Oromo translations. Have a native speaker review them before
// the demo. The type below forces this file to have exactly the same keys
// as en.ts, so a missing translation is caught by `npx tsc --noEmit`.
export const om: typeof en = {
  common: {
    loading: 'Fe’aa jira…',
    retry: 'Irra deebi’i',
    seeAll: 'Hunda ilaali',
    comingSoon: 'Dhiyeenya',
    back: 'Duubatti',
    cancel: 'Haqi',
  },
  tabs: {
    home: 'Mana',
    payments: 'Kaffaltiiwwan',
    activity: 'Sochii',
    profile: 'Piroofaayilii',
  },
  status: {
    confirmed: 'Mirkanaa’e',
    pending: 'Eegaa jira',
    failed: 'Hin milkoofne',
    expired: 'Yeroon darbe',
    reversed: 'Deebi’e',
    cancelled: 'Haqameera',
    late: 'Turtee',
    due: 'Kaffalamuu qaba',
  },
  providerStatus: {
    connected: 'Walqabate',
    action_required: 'Tarkaanfii barbaada',
    disabled: 'Cufame',
    unavailable: 'Hin argamu',
  },
  time: {
    justNow: 'Amma',
    minutesAgo: 'Daqiiqaa {{value}} dura',
    hoursAgo: 'Sa’aatii {{value}} dura',
    yesterday: 'Kaleessa',
  },
  weekdays: {
    '0': 'Dil',
    '1': 'Wix',
    '2': 'Qib',
    '3': 'Roo',
    '4': 'Kam',
    '5': 'Jim',
    '6': 'San',
  },
  test: {
    badge: 'QORANNOO',
    banner: 'Haala qorannoo: kaffaltiin kun dhugaa miti.',
  },
  home: {
    greeting: 'Akkam jirta,',
    notifications: 'Beeksisoota',
    collectedToday: 'Har’a walitti qabame',
    paymentsConfirmed: 'Kaffaltiiwwan mirkanaa’an {{value}}',
    pendingLabel: 'Eegaa jira, kan armaan olitti hin lakkaa’amne',
    pendingCount: '{{value}} eegaa jira',
    needsAttention: 'Xiyyeeffannoo barbaada',
    pendingBody:
      'Kaffaltiiwwan {{value}} ammallee eegaa jiru. Hanga mirkanaa’utti meeshaa hin kenninaa.',
    quickActions: 'Tarkaanfiiwwan ariifachiisoo',
    pay: 'Kaffali',
    receive: 'Fudhadhu',
    request: 'Gaafadhu',
    collections: 'Funaannoo',
    recentActivity: 'Sochii dhiyoo',
    noActivityTitle: 'Ammaaf sochiin hin jiru',
    noActivityBody: 'Kaffaltiin yeroo dhufu as irratti mul’ata.',
    paymentMethods: 'Mala kaffaltii',
    noProviders: 'Ammaaf mala kaffaltii walqabate hin jiru.',
    lastSevenDays: 'Guyyoota 7 darban',
    lastSevenDaysHint: 'Kaffaltiiwwan mirkanaa’an guyyaa guyyaan',
    errorTitle: 'Wanti tokko dogoggora ta’e',
    errorBody: 'Daashboordii kee fe’uu hin dandeenye.',
  },
  payments: {
    title: 'Kaffaltiiwwan',
    subtitle: 'Kaffali, fudhadhu, akkasumas haala kaffaltii kee to’adhu.',
    pay: 'Kaffali',
    payBody: 'Koodii QR iskaan godhi yookaan liinkii banuun kaffali.',
    receive: 'Fudhadhu',
    receiveBody: 'Koodii QR kee agarsiisi yookaan liinkii kaffaltii qoodi.',
    request: 'Kaffaltii gaafadhu',
    requestBody: 'Hanga murtaa’e yeroo xumuraa wajjin gaafadhu.',
    collections: 'Funaannoo',
    collectionsBody: 'Gumaacha Gargaarsaa fi Iqubii.',
    providers: 'Mala kaffaltii',
    providersBody: 'Dhiyeessitoota maamiloonni ittiin kaffaluu danda’an walqabsiisi, to’adhu.',
  },
  providers: {
    title: 'Mala kaffaltii',
    intro: 'Maamiloonni malawwan walqabatanii fi banaman qofa fayyadamanii kaffaluu danda’u.',
    connected: 'Malawwan walqabatan',
    available: 'Dabaluuf kan jiran',
    noneAvailable: 'Malawwan jiran hundi dabalamaniiru.',
    connect: 'Walqabsiisi',
    finishSetup: 'Qophii xumuri',
    note: 'Kun dhiyeessitoota qorannoo ti. Baankiiwwanii fi waalaatiin dhugaa dhiyeessaa tokkoon tokkoon isaanii irraa heyyama fi ragaa barbaadu; isaan sarvarii irra turu malee app kana keessa hin jiran.',
    readOnly: 'Abbaan qabeenyaa fi bulchiinsa qofti mala kaffaltii jijjiiruu danda’a.',
    loadError: 'Malawwan kaffaltii kee fe’uu hin dandeenye.',
    actionError: 'Kun hin milkoofne. Maaloo irra deebi’ii yaali.',
  },
  receive: {
    title: 'Fudhadhu',
    staticTitle: 'Koodii QR kaffaltii kee',
    staticHint:
      'Maamiloonni koodii kana iskaan godhanii hanga kaffaluu barbaadan galchu. Koodiin kun hanga yookaan odeeffannoo akaawuntii hin qabu.',
    scanToPay: 'Kaffaluuf iskaan godhi',
    fullScreen: 'Iskiriinii guutuu agarsiisi',
    share: 'Qoodi',
    copyLink: 'Liinkii koopii godhi',
    copied: 'Koopii ta’eera',
    qrOffTitle: 'QR kun cufameera',
    qrOffBody: 'Hanga deebitee banutti maamiloonni itti kaffaluu hin danda’an.',
    manageQr: 'QR to’adhu',
    rotate: 'QR bakka buusi',
    rotateConfirmTitle: 'QR kana bakka buusuu?',
    rotateConfirmBody:
      'QR amma jiru battalumatti hojii dhaaba. Koopiiwwan maxxanfaman bakka buusuun barbaachisa.',
    turnOff: 'QR cufi',
    turnOffConfirmTitle: 'QR kana cufuu?',
    turnOffConfirmBody: 'Warri iskaan godhan akka hin hojjenne ni argu.',
    turnOn: 'QR bani',
    requests: 'Gaaffii kaffaltii',
    newRequest: 'Haaraa',
    noRequestsTitle: 'Ammaaf gaaffiin hin jiru',
    noRequestsBody: 'Hanga murtaa’e kaffalchiisuuf gaaffii uumi.',
    createTitle: 'Gaaffii kaffaltii haaraa',
    amount: 'Hanga',
    description: 'Ibsa',
    descriptionPlaceholder: 'Fakkeenyaaf: Ajaja laancii',
    orderReference: 'Lakkoofsa ajajaa ykn invoyisii',
    optional: 'filannoo',
    expiry: 'Yeroon xumuramu',
    expiry15: 'Daqiiqaa 15',
    expiry60: 'Sa’aatii 1',
    expiry1440: 'Sa’aatii 24',
    expiry10080: 'Guyyaa 7',
    create: 'Gaaffii uumi',
    requestTitle: 'Gaaffii kaffaltii',
    reference: 'Lakkoofsa wabii',
    orderNumber: 'Lakkoofsa ajajaa',
    expiresIn: 'Kan xumuramu',
    expiredNote: 'Gaaffiin kun yeroon isaa darbeera; kaffalamuu hin danda’u.',
    paidNote: 'Gaaffiin kun kaffalameera.',
    cancelledNote: 'Gaaffiin kun haqameera.',
    cancelRequest: 'Gaaffii haqi',
    cancelConfirmTitle: 'Gaaffii kana haquu?',
    cancelConfirmBody: 'Maamiloonni kana kaffaluu hin danda’an.',
    keepRequest: 'Itti fufi',
    testToolsTitle: 'Meeshaalee qorannoo',
    testToolsBody:
      'Maamilli gaaffii kana kaffaluu fakkeessi. Kunis daldala mirkanaa’e fakkeenyaa uuma.',
    simulate: 'Kaffaltii maamilaa fakkeessi',
    shareStatic: '{{name}}: Jimma Open Pay’n kaffali.',
    shareRequest: 'Maaloo Jimma Open Pay’n {{amount}} kaffali.',
    status: {
      paid: 'Kaffalameera',
    },
    errors: {
      amountRequired: 'Hanga zeeroo caalu galchi.',
      amountTooLarge: 'Hanga kun daangaa eeyyamame ol dha.',
      forbidden: 'Hojii kana raawwachuuf hayyama hin qabdu.',
      failed: 'Kun hin milkoofne. Maaloo irra deebi’ii yaali.',
      loadFailed: 'Fuula kana fe’uu hin dandeenye.',
    },
  },
  pay: {
    title: 'Kaffali',
    scanHint: 'Kaameraa koodii QR Jimma Open Pay irra qabi.',
    cameraNeededTitle: 'Kaameraan barbaachisa',
    cameraNeededBody:
      'Koodii QR iskaan gochuuf kaameraa eeyyami. Akkasumas liinkii armaan gadii maxxansuu dandeessa.',
    allowCamera: 'Kaameraa eeyyami',
    openSettings: 'Qindaa’ina bani',
    pasteTitle: 'Yookaan liinkii kaffaltii maxxansi',
    pasteLabel: 'Liinkii kaffaltii',
    pastePlaceholder: 'jimmaopenpay://pay/…',
    continue: 'Itti fufi',
    demoTitle: 'Fudhattoota qorannoo yaali',
    demoBody: 'Adeemsa Kaffali qorachuuf fudhattoota fakkeenyaa.',
    demoAnyAmount: 'Hanga ati galchita',
    demoFixed: 'Hanga murtaa’e: {{amount}}',
    demoPaid: 'Duraan kaffalameera',
    invalidCode: 'Kun koodii Jimma Open Pay miti.',
    collectionLater:
      'Liinkiiwwan gumaachaa fuula kaffaltii weebii irratti kaffalamu. Ammaan app kana keessatti kaffalamuu hin danda’an.',
    confirmTitle: 'Kaffaltii mirkaneessi',
    payTo: 'Kan kaffaltu',
    amount: 'Hanga',
    fixedAmount: 'Fudhataan murteesse. Hin jijjiiramu.',
    expiresIn: 'Gaaffiin kan xumuramu',
    reference: 'Lakkoofsa wabii',
    method: 'Mala kaffaltii',
    chooseMethod: 'Akkamitti kaffaluu akka barbaaddu filadhu',
    noMethods: 'Fudhataan kun amma mala kaffaltii hin qabu.',
    reviewTitle: 'Irra deebi’ii ilaali',
    summaryTo: 'Kan',
    summaryMethod: 'Mala',
    summaryAmount: 'Hanga',
    payButton: '{{amount}} kaffali',
    scenarioTitle: 'Haala qorannoo',
    scenarioBody: 'Dhiyeessaan fakkeenyaa akkamitti deebii akka kennu filadhu.',
    scenario: {
      success: 'Milkaa’e',
      delayed: 'Boodatti hafe',
      failed: 'Hin milkoofne',
      timeout: 'Yeroon darbe',
      duplicate: 'Deebii lamaa',
    },
    scenarioHint: {
      success: 'Yeroo gabaabaa booda ni mirkanaa’a.',
      delayed: 'Sekondii muraasaaf eegaa turee booda ni mirkanaa’a.',
      failed: 'Dhiyeessaan kaffaltii kana ni didda.',
      timeout:
        'Dhiyeessaan deebii hin kennu. Nu ilaaluu itti fufna; boodarra bu’aan ni argama, kaffaltiin lammaffaa hin jiru.',
      duplicate:
        'Ni mirkanaa’a; dhiyeessaan mirkaneessa tokko altokko erga. Tokko qofatu hojiirra oola.',
    },
    errors: {
      not_found: 'Koodiin kun amma hojii irra hin jiru.',
      invalid: 'Koodiin kun amma hojii irra hin jiru.',
      inactive: 'QR kun hojii irra hin jiru.',
      expired: 'Gaaffiin kaffaltii kun yeroon isaa darbeera.',
      paid: 'Gaaffiin kaffaltii kun duraanuu kaffalameera.',
      cancelled: 'Gaaffiin kaffaltii kun haqameera.',
      own_receiver:
        'Kun koodii kee ti. Nama biraa akka kaffaluu gaafadhu, yookaan meeshaalee qorannoo gaaffii irra jiran fayyadami.',
      amountRequired: 'Hanga zeeroo caalu galchi.',
      amountTooLarge: 'Hanga kun daangaa eeyyamame ol dha.',
      invalid_amount: 'Hanga kun daangaa eeyyamame ol dha.',
      provider_not_accepted: 'Fudhataan mala kaffaltii sana hin fudhatu.',
      attempt_in_progress:
        'Kaffaltiin gaaffii kanaaf adeemsa irra jira. Irra deebi’uun kaffaluu mannaa haala isaa ilaali.',
      idempotency_conflict: 'Kaffaltiin kun jijjiirameera. Maaloo irra deebi’ii ilaalii yaali.',
      failed: 'Kun hin milkoofne. Maaloo irra deebi’ii yaali.',
    },
    status: {
      processingTitle: 'Dhiyeessaa kee wajjin mirkaneessaa jira…',
      processingBody: 'Maaloo eegi. Appii hin cufin yookaan irra deebi’ii hin kaffalin.',
      pendingTitle: 'Kaffaltiin eegaa jira',
      pendingDelayed:
        'Dhiyeessaan kee yeroo baayyee fudhatee mirkaneessaa jira. Ilaaluu itti fufna. Irra deebi’ii hin kaffalin.',
      pendingTimeout:
        'Dhiyeessaa kee irraa deebii hin arganne. Ilaaluu itti fufna. Irra deebi’ii hin kaffalin.',
      confirmedTitle: 'Kaffaltiin mirkanaa’eera',
      confirmedBody: 'Dhiyeessaan kaffaltii kana mirkaneesseera.',
      failedTitle: 'Kaffaltiin hin milkoofne',
      failedBody: 'Dhiyeessaan kaffaltiin kun akka hin milkoofne gabaasseera.',
      checkAgain: 'Irra deebi’ii ilaali',
      viewReceipt: 'Raashiidii ilaali',
      done: 'Xumurameera',
      tryAgain: 'Irra deebi’ii yaali',
      backHome: 'Gara Manaatti deebi’i',
      duplicateNote:
        'Yaadannoo qorannoo: dhiyeessaan mirkaneessa tokko altokko erge. Tokko qofatu hojiirra oole, kanaaf altokko qofa kaffalameera.',
    },
  },
  receipt: {
    title: 'Raashiidii',
    paidTo: 'Kan kaffalameef',
    receivedFrom: 'Kan irraa fudhatame',
    amount: 'Hanga',
    method: 'Mala kaffaltii',
    providerReference: 'Lakkoofsa dhiyeessaa',
    receiptNumber: 'Lakkoofsa raashiidii',
    transaction: 'Daldala',
    date: 'Guyyaa fi sa’aatii',
    share: 'Raashiidii qoodi',
    shareText: 'Raashiidii {{reference}}: {{amount}} {{direction}} {{name}} guyyaa {{date}}.',
    sharePaid: 'kaffalame',
    shareReceived: 'irraa fudhatame',
    view: 'Raashiidii ilaali',
    onlyConfirmed: 'Raashiidiin kaffaltii mirkanaa’eef qofa kennama.',
    loadFailed: 'Raashiidii kana fe’uu hin dandeenye.',
  },
  activity: {
    title: 'Sochii',
    searchLabel: 'Barbaadi',
    searchPlaceholder: 'Maqaa, lakkoofsa wabii yookaan hanga',
    filter: {
      all: 'Hunda',
      received: 'Fudhatame',
      paid: 'Kaffalame',
      pending: 'Eegaa jira',
      failed: 'Hin milkoofne',
    },
    group: {
      today: 'Har’a',
      yesterday: 'Kaleessa',
      earlier: 'Duraan',
    },
    emptyTitle: 'Ammaaf sochiin hin jiru',
    emptyBody: 'Kaffaltiiwwan ati ergitu fi fudhatu as irratti mul’atu.',
    noResultsTitle: 'Wanti wal simu hin jiru',
    noResultsBody: 'Barbaacha yookaan calaltuu biraa yaali.',
    clearFilters: 'Calaltuu haqi',
    loadError: 'Odeeffannoo kana fe’uu hin dandeenye.',
    detailTitle: 'Daldala',
    reference: 'Lakkoofsa wabii',
    method: 'Mala kaffaltii',
    providerReference: 'Lakkoofsa dhiyeessaa',
    started: 'Eegale',
    confirmedAt: 'Mirkanaa’e',
    history: 'Seenaa haala',
    historyKind: {
      initiated: 'Kaffaltiin eegale',
      pending: 'Dhiyeessaa eegaa jira',
      confirmed: 'Dhiyeessaan mirkaneesse',
      failed: 'Hin milkoofne',
      expired: 'Yeroon darbe',
      reversed: 'Deebi’e',
    },
    pendingReason: {
      delayed_confirmation: 'Dhiyeessaan mirkaneessuu keessatti saffisa hin qabu.',
      provider_timeout: 'Dhiyeessaan deebii hin kennine.',
    },
    note: {
      pendingReceived:
        'Kaffaltiin kun ammallee hin mirkanaa’in. Meeshaa hin kenninaa yookaan akka kaffalame hin lakkaa’inaa.',
      pendingPaid: 'Dhiyeessaa kee wajjin ilaaluu itti fufna. Irra deebi’ii hin kaffalin.',
      failed: 'Dhiyeessaan kaffaltiin kun akka hin milkoofne gabaasseera.',
      expired: 'Gaaffiin kun osoo hin kaffalamin yeroon isaa darbeera.',
      reversed: 'Kaffaltiin kun deebi’eera.',
    },
    checkStatus: 'Haala ilaali',
    noReceiptYet: 'Raashiidiin kaffaltiin erga mirkanaa’ee booda kennama.',
  },
  collections: {
    title: 'Funaannoo',
    loadError: 'Funaannoowwan kee fe’uu hin dandeenye.',
    newCollection: 'Funaannoo haaraa',
    emptyTitle: 'Ammaaf funaannoon hin jiru',
    emptyBody:
      'Qabxii tokkoof maallaqa funaanuuf Gumaacha Gargaarsaa, yookaan garee qusannoof Iqubii uumi.',
    kind: {
      care_fund: 'Gumaacha Gargaarsaa',
      iqub: 'Iqubii',
    },
    kindHint: {
      care_fund:
        'Qabxii tokkoof maallaqa funaani. Namni liinkii qabu hundi gumaachuu danda’a. Kaffaltiin mirkanaa’e qofatu lakkaa’ama.',
      iqub: 'Garee qusannoo. Miseensi hundi marsaa hundaaf hanga wal fakkaatu kaffala; qabeenyi kun yeroo yeroon miseensa tokkotti kennama.',
    },
    cardCareFund: '{{amount}} kan {{target}} · {{percent}}%',
    cardCareFundNoTarget: '{{amount}} funaanameera',
    cardIqub: 'Marsaa {{cycle}} kan {{count}} · {{paid}}/{{members}} kaffalaniiru',
    cardIqubEmpty: 'Ammaaf miseensi hin jiru',
    create: {
      title: 'Funaannoo haaraa',
      name: 'Maqaa',
      namePlaceholderCareFund: 'Fakkeenyaaf: Gumaacha Mana Yaalaa',
      namePlaceholderIqub: 'Fakkeenyaaf: Iqubii Maatii',
      description: 'Ibsa',
      optional: 'filannoo',
      target: 'Hanga kaayyoo',
      targetHint: 'Kaayyoon yoo hin jirre duwwaa dhiisi.',
      contribution: 'Hanga miseensi tokko marsaa tokkoof kaffalu',
      frequency: 'Yeroo meeqaaf',
      frequencyOptions: {
        weekly: 'Torbanitti',
        biweekly: 'Torban 2 tti',
        monthly: 'Ji’aan',
      },
      start: 'Marsaan jalqabaa kan jalqabu',
      startOptions: {
        d0: 'Har’a',
        d7: 'Torban 1 booda',
        d14: 'Torban 2 booda',
        d30: 'Ji’a 1 booda',
      },
      submit: 'Uumi',
    },
    detail: {
      contributionLink: 'Liinkii gumaacha',
      shareMessage: '{{name}}: Jimma Open Pay’n gumaachi.',
      linkNote:
        'Keessummoonni fuula kaffaltii weebii irratti kaffalu; kunis appii weebii wajjin dhufa. Yeroo ammaa liinkiin kun qorannoof qofa.',
    },
    careFund: {
      confirmedSoFar: 'Hanga ammaa mirkanaa’e',
      percentOfGoal: '{{percent}}% kaayyoo irraa',
      goal: 'Kaayyoo {{target}}',
      goalReached: 'Kaayyoon gaheera',
      remaining: '{{amount}} ammallee barbaachisa',
      contributors: 'Gumaachitoonni {{count}}',
      pendingNote:
        '{{amount}} eegaa jira ({{count}}). Hanga mirkanaa’utti hin lakkaa’amu.',
      failedNote: 'Gumaachi hin milkoofne {{count}} hin lakkaa’amu.',
      contributions: 'Gumaachawwan',
      noContributions: 'Ammaaf gumaachi hin jiru.',
    },
    iqub: {
      cycleTitle: 'Marsaa {{cycle}} kan {{count}}',
      due: 'Guyyaa kaffalamu {{date}}',
      potGoesTo: 'Qabeenyi {{name}} tti kennama',
      collected: '{{collected}} kan {{expected}} funaanameera',
      noMembersTitle: 'Miseensa jalqabaa dabali',
      noMembersBody:
        'Marsaawwan garichi miseensa yoo qabaate jalqabu. Miseensi hundi marsaa hundaaf {{amount}} kaffala.',
      members: 'Miseensota',
      addMember: 'Miseensa dabali',
      memberName: 'Maqaa guutuu',
      memberPhone: 'Lakkoofsa bilbilaa',
      memberPhoneHint: 'Fakkeenya: 0912345678',
      add: 'Miseensa dabali',
      unassigned: 'Kaffaltiiwwan nama hin qabne',
      unassignedBody:
        'Kaffaltiiwwan kun lakkoofsa miseensa hin taane irraa dhufan. Tokkoon tokkoon isaanii miseensa sirrii wajjin walitti fidi.',
      assign: 'Kenni',
      assignTitle: 'Miseensa tokkotti kenni',
      assignBody: 'Eenyutu kaffaltii kana akka raawwate filadhu.',
      cycles: 'Marsaawwan',
      cycleRow: 'Marsaa {{cycle}}',
      paidOf: '{{paid}} kan {{total}} kaffalaniiru',
      payoutRecorded: 'Qabeenyi kennameera',
      recordPayout: 'Kennaa galmeessi',
      payoutTitle: 'Kennaa marsaa {{cycle}} galmeessuu?',
      payoutBody:
        'Kun qabeenyi akka kenname qofa galmeessa. Jimma Open Pay maallaqa kana hin sochoosu.',
      payoutConfirm: 'Kennaa galmeessi',
    },
    status: {
      paid: 'Kaffalameera',
    },
    test: {
      title: 'Meeshaalee qorannoo',
      body: 'Dhiyeessaa fakkeenyaa irraa gumaachawwan fakkeessi. Wanti uumame hundi QORANNOO jedhamee mallattaa’a.',
      who: 'Gumaachaa',
      amount: 'Hanga',
      simulatePaid: 'Kaffalame fakkeessi',
      simulatePending: 'Eegaa jira fakkeessi',
      simulateFailed: 'Hin milkoofne fakkeessi',
      settlePending: 'Kaffaltii eegaa jiru mirkaneessi',
      failPending: 'Kaffaltii eegaa jiru hin milkaa’iin godhi',
      unknownPayer: 'Lakkoofsa hin beekamne irraa kaffaltii fakkeessi',
    },
    errors: {
      invalid_name: 'Maqaa arfii 2 hanga 60 gidduu galchi.',
      invalid_text: 'Barreeffamni kun dheeraadha.',
      invalid_amount: 'Hanga zeeroo caalu, daangaa keessa galchi.',
      invalid_phone: 'Lakkoofsa bilbilaa Itiyoophiyaa sirrii galchi, fakkeenyaaf 0912345678.',
      duplicate_member: 'Lakkoofsi bilbilaa kun duraanuu miseensa dha.',
      too_many_members: 'Iqubiin kun daangaa miseensotaa gaheera.',
      invalid_frequency: 'Marsaawwan yeroo meeqaaf akka deddeebi’an filadhu.',
      invalid_start: 'Marsaan jalqabaa yoom akka jalqabu filadhu.',
      invalid_cycle: 'Marsaan sun jijjiiramuu hin danda’u.',
      no_members: 'Dura miseensa dabali.',
      not_an_iqub: 'Kun Iqubiif qofa hojjeta.',
      conflict: 'Kun amma hin danda’amu. Fuulli haaromfameera.',
      not_found: 'Wanti kun hin argamne.',
      forbidden: 'Hojii kana raawwachuuf hayyama hin qabdu.',
      no_provider: 'Mala kaffaltii banamee hin jiru. Mala kaffaltii keessatti tokko bani.',
      failed: 'Kun hin milkoofne. Maaloo irra deebi’ii yaali.',
    },
  },
  direction: {
    received: 'Fudhatame',
    paid: 'Kaffalame',
  },
};
__JOP_EOF__

write_file "src/services/types.ts"
cat > "src/services/types.ts" <<'__JOP_EOF__'
import type { ParsedPaymentLink } from '@/lib/payment-links';
import type {
  AvailableProvider,
  Collection,
  CollectionDetail,
  CollectionListItem,
  Contributor,
  DailyTotal,
  IqubFrequency,
  DemoReceiver,
  HomeSummary,
  PayTarget,
  PaymentAttempt,
  PaymentRequest,
  PaymentScenario,
  ProviderConnection,
  Receipt,
  StaticQr,
  Transaction,
  TransactionDetail,
  UserProfile,
  Workspace,
} from '@/types/domain';

/**
 * Screens depend on these interfaces only. Today they are implemented by
 * services/mock; later services/api replaces them without touching screens.
 */
export interface HomeService {
  getSession(): Promise<{ user: UserProfile; workspace: Workspace }>;
  getSummary(workspaceId: string): Promise<HomeSummary>;
  getRecentTransactions(
    workspaceId: string,
    limit: number,
  ): Promise<Transaction[]>;
  getWeeklyTotals(workspaceId: string): Promise<DailyTotal[]>;
  getProviders(workspaceId: string): Promise<ProviderConnection[]>;
  getUnreadNotificationCount(): Promise<number>;
}

export type ProvidersOverview = {
  connected: ProviderConnection[];
  available: AvailableProvider[];
  /** Only owners and admins may change payment methods. */
  canManage: boolean;
};

export interface ProvidersService {
  getOverview(): Promise<ProvidersOverview>;
  connect(providerId: string): Promise<void>;
  setEnabled(providerId: string, enabled: boolean): Promise<void>;
  finishSetup(providerId: string): Promise<void>;
}

export type CreateRequestInput = {
  amountMinor: number;
  description: string;
  orderReference: string;
  expiresInMinutes: number;
};

export type ReceiveOverview = {
  qr: StaticQr;
  requests: PaymentRequest[];
  /** Replace, turn on and turn off the static QR. */
  canManageQr: boolean;
  canCreateRequests: boolean;
};

export interface ReceiveService {
  getOverview(): Promise<ReceiveOverview>;
  rotateStaticQr(): Promise<void>;
  setStaticQrActive(active: boolean): Promise<void>;
  getRequest(id: string): Promise<PaymentRequest>;
  createRequest(input: CreateRequestInput): Promise<PaymentRequest>;
  cancelRequest(id: string): Promise<void>;
}

/**
 * Test-only helpers for the simulated provider. Everything they create is
 * marked TEST. The real backend exposes the same thing through the mock
 * provider adapter's simulation endpoint.
 */
export interface TestToolsService {
  simulateCustomerPayment(requestId: string): Promise<void>;
  simulateContribution(input: SimulateContributionInput): Promise<void>;
  /** Settles a pending contribution the way the provider eventually would. */
  resolveContribution(
    contributionId: string,
    outcome: 'confirmed' | 'failed',
  ): Promise<void>;
}

export type StartPaymentInput = {
  kind: 'receiver' | 'request';
  token: string;
  /** Used for a static QR. For a fixed request the server uses its own amount. */
  amountMinor: number;
  providerId: string;
  /** Same key = same payment. Sending it twice never charges twice. */
  idempotencyKey: string;
  /** Test only: how the simulated provider should respond. */
  scenario: PaymentScenario;
};

export interface PayService {
  /** Resolves a scanned code. Throws an error code such as expired or paid. */
  resolveLink(link: ParsedPaymentLink): Promise<PayTarget>;
  startPayment(input: StartPaymentInput): Promise<PaymentAttempt>;
  /** Asks the server for the verified status of an attempt. */
  getAttempt(id: string): Promise<PaymentAttempt>;
  /** Only confirmed transactions have a receipt. */
  getReceipt(transactionId: string): Promise<Receipt>;
  listDemoReceivers(): Promise<DemoReceiver[]>;
}

export interface ActivityService {
  /** Newest first. The real API will page this list. */
  listTransactions(): Promise<Transaction[]>;
  getTransaction(id: string): Promise<TransactionDetail>;
}

export type CreateCareFundInput = {
  name: string;
  description: string;
  /** Optional goal in minor units. */
  targetMinor: number | null;
};

export type CreateIqubInput = {
  name: string;
  description: string;
  contributionMinor: number;
  frequency: IqubFrequency;
  /** 0 = today. The first cycle's date is today plus this many days. */
  startInDays: number;
};

export interface CollectionsService {
  list(): Promise<{ items: CollectionListItem[]; canManage: boolean }>;
  get(id: string): Promise<CollectionDetail>;
  createCareFund(input: CreateCareFundInput): Promise<Collection>;
  createIqub(input: CreateIqubInput): Promise<Collection>;
  addMember(
    collectionId: string,
    input: { name: string; phone: string },
  ): Promise<Contributor>;
  /** Matches an unassigned payment to a member. */
  assignContribution(
    collectionId: string,
    contributionId: string,
    contributorId: string,
  ): Promise<void>;
  /** Records that the pot was handed over. The app never moves this money. */
  recordPayout(collectionId: string, cycle: number): Promise<void>;
}

export type SimulateContributionInput = {
  collectionId: string;
  /** An Iqub member, or leave empty and pass a name and phone. */
  contributorId?: string;
  name?: string;
  phone?: string;
  /** Care Fund only. An Iqub uses its fixed amount. */
  amountMinor?: number;
  outcome: 'confirmed' | 'pending' | 'failed';
};

export interface AppServices {
  home: HomeService;
  activity: ActivityService;
  providers: ProvidersService;
  receive: ReceiveService;
  collections: CollectionsService;
  pay: PayService;
  testTools: TestToolsService;
}
__JOP_EOF__

write_file "src/services/index.ts"
cat > "src/services/index.ts" <<'__JOP_EOF__'
import { mockActivityService } from './mock/activity-service';
import { mockCollectionsService } from './mock/collections-service';
import { mockHomeService } from './mock/home-service';
import { mockPayService } from './mock/pay-service';
import { mockProvidersService } from './mock/providers-service';
import { mockReceiveService } from './mock/receive-service';
import { mockTestTools } from './mock/test-tools';
import type { AppServices } from './types';

/**
 * The one place that decides where data comes from.
 * When the backend is ready, import the API implementations here instead
 * (for example from ./api) and no screen has to change.
 */
export const services: AppServices = {
  home: mockHomeService,
  activity: mockActivityService,
  providers: mockProvidersService,
  receive: mockReceiveService,
  collections: mockCollectionsService,
  pay: mockPayService,
  testTools: mockTestTools,
};
__JOP_EOF__

write_file "src/services/mock/store.ts"
cat > "src/services/mock/store.ts" <<'__JOP_EOF__'
import type {
  Collection,
  Contribution,
  Contributor,
  PaymentAttempt,
  TransactionHistoryEntry,
  PaymentRequest,
  PaymentScenario,
  ProviderConnection,
  Transaction,
} from '@/types/domain';

import { buildMockTransactions, mockProviders } from './data';

type RawRequest = Omit<PaymentRequest, 'status'> & {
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

/**
 * In-memory state shared by the mock services, so a change made on one screen
 * shows up on the others. It resets when the app restarts. The real backend
 * replaces this entirely.
 */
export const store: {
  providers: ProviderConnection[];
  transactions: Transaction[];
  requests: RawRequest[];
  attempts: RawAttempt[];
  collections: Collection[];
  members: Record<string, Contributor[]>;
  contributions: RawContribution[];
  /** Recorded payouts, keyed by "collectionId:cycle". */
  payouts: Record<string, string>;
  /** Status history per transaction id, recorded as events are applied. */
  history: Record<string, TransactionHistoryEntry[]>;
  /** Provider events already applied. Repeats are ignored (webhook dedupe). */
  processedEvents: Set<string>;
  /** Demo requests that have been paid. A fixed request is paid only once. */
  demoPaid: Set<string>;
  demoRequestExpiresAt: string;
  staticQrToken: string;
  staticQrActive: boolean;
  counters: {
    request: number;
    transaction: number;
    attempt: number;
    collection: number;
    contributor: number;
    contribution: number;
  };
} = {
  providers: [...mockProviders],
  transactions: buildMockTransactions(),
  requests: [],
  attempts: [],
  collections: [],
  members: {},
  contributions: [],
  payouts: {},
  history: {},
  processedEvents: new Set<string>(),
  demoPaid: new Set<string>(),
  demoRequestExpiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
  staticQrToken: 'rcv_demo4f8k2m9x1a7q',
  staticQrActive: true,
  counters: {
    request: 0,
    transaction: 12,
    attempt: 0,
    collection: 0,
    contributor: 0,
    contribution: 0,
  },
};

export type { RawRequest };

export function recordHistory(
  transactionId: string,
  entry: TransactionHistoryEntry,
): void {
  store.history[transactionId] = [...(store.history[transactionId] ?? []), entry];
}
__JOP_EOF__

write_file "src/services/mock/pay-service.ts"
cat > "src/services/mock/pay-service.ts" <<'__JOP_EOF__'
import { MAX_PAYMENT_MINOR } from '@/lib/limits';
import type { ParsedPaymentLink } from '@/lib/payment-links';
import type { PayService } from '@/services/types';
import type {
  PaymentAttempt,
  PayTarget,
  PendingReason,
  Receipt,
  Transaction,
} from '@/types/domain';

import { DEMO_RECEIVERS } from './demo-receivers';
import { delay, providerReferenceFor } from './helpers';
import { recordHistory, store, type RawAttempt } from './store';

type Outcome = {
  status: PaymentAttempt['status'];
  pendingReason: PendingReason | null;
};

/**
 * Finds what a scanned code points to, or throws an error code.
 * The app never decides this: it only displays the result.
 */
function findTarget(link: ParsedPaymentLink): PayTarget {
  // Contributions to a Care Fund or Iqub are paid through the guest payment page (web).
  if (link.type === 'collection') {
    throw new Error('not_found');
  }

  if (link.type === 'receiver') {
    // Your own QR cannot be paid by you. A replaced (old) token is simply unknown.
    if (link.token === store.staticQrToken) {
      throw new Error(store.staticQrActive ? 'own_receiver' : 'inactive');
    }
    const demo = DEMO_RECEIVERS.find(
      (d) => d.kind === 'receiver' && d.token === link.token,
    );
    if (!demo) {
      throw new Error('not_found');
    }
    return {
      kind: 'receiver',
      token: demo.token,
      receiverName: demo.name,
      acceptedProviders: demo.accepted,
      request: null,
    };
  }

  const own = store.requests.find((r) => r.token === link.token);
  if (own) {
    throw new Error('own_receiver');
  }
  const demo = DEMO_RECEIVERS.find(
    (d) => d.kind === 'request' && d.token === link.token,
  );
  if (!demo || !demo.request) {
    throw new Error('not_found');
  }
  if (store.demoPaid.has(demo.token)) {
    throw new Error('paid');
  }
  if (new Date(store.demoRequestExpiresAt).getTime() <= Date.now()) {
    throw new Error('expired');
  }
  return {
    kind: 'request',
    token: demo.token,
    receiverName: demo.name,
    acceptedProviders: demo.accepted,
    request: {
      amountMinor: demo.request.amountMinor,
      currency: 'ETB',
      description: demo.request.description,
      reference: demo.request.reference,
      expiresAt: store.demoRequestExpiresAt,
    },
  };
}

/** What the simulated provider reports, based on time since the attempt began. */
function outcomeAt(raw: RawAttempt, elapsedMs: number): Outcome {
  if (elapsedMs < 2000) {
    return { status: 'processing', pendingReason: null };
  }
  switch (raw.scenario) {
    case 'success':
    case 'duplicate':
      return { status: 'confirmed', pendingReason: null };
    case 'failed':
      return { status: 'failed', pendingReason: null };
    case 'delayed':
      return elapsedMs < 9000
        ? { status: 'pending', pendingReason: 'delayed_confirmation' }
        : { status: 'confirmed', pendingReason: null };
    case 'timeout':
      // The provider never answered. Reconciliation finds the real result later.
      return elapsedMs < 15000
        ? { status: 'pending', pendingReason: 'provider_timeout' }
        : { status: 'confirmed', pendingReason: null };
  }
}

function updateTransaction(id: string, patch: Partial<Transaction>) {
  store.transactions = store.transactions.map((tx) =>
    tx.id === id ? { ...tx, ...patch } : tx,
  );
}

/**
 * Applies one provider event exactly once. A repeated event (a duplicate
 * webhook) is recognised by its id and ignored, so it can never create a
 * second confirmation.
 */
function applyEvent(raw: RawAttempt, eventId: string, outcome: Outcome): void {
  if (store.processedEvents.has(eventId)) {
    raw.duplicateCallbackIgnored = true;
    return;
  }
  store.processedEvents.add(eventId);

  raw.status = outcome.status;
  raw.pendingReason = outcome.pendingReason;

  if (outcome.status !== 'processing') {
    recordHistory(raw.transactionId, {
      kind: outcome.status,
      at: new Date().toISOString(),
      pendingReason: outcome.pendingReason,
    });
  }

  if (outcome.status === 'confirmed') {
    updateTransaction(raw.transactionId, {
      status: 'confirmed',
      confirmedAt: new Date().toISOString(),
    });
    if (raw.kind === 'request') {
      store.demoPaid.add(raw.targetToken);
    }
  } else if (outcome.status === 'failed') {
    updateTransaction(raw.transactionId, { status: 'failed' });
  }
}

/** The "verification": moves an attempt forward to whatever the provider reports. */
function sync(raw: RawAttempt): RawAttempt {
  const elapsed = Date.now() - new Date(raw.createdAt).getTime();
  const outcome = outcomeAt(raw, elapsed);

  if (outcome.status !== raw.status || outcome.pendingReason !== raw.pendingReason) {
    const eventId = `${raw.id}:${outcome.status}`;
    applyEvent(raw, eventId, outcome);
    if (raw.scenario === 'duplicate' && outcome.status === 'confirmed') {
      applyEvent(raw, eventId, outcome); // the provider sends it again
    }
  }
  return raw;
}

function toPublic(raw: RawAttempt): PaymentAttempt {
  return {
    id: raw.id,
    status: raw.status,
    pendingReason: raw.pendingReason,
    receiverName: raw.receiverName,
    amountMinor: raw.amountMinor,
    currency: raw.currency,
    providerName: raw.providerName,
    transactionId: raw.transactionId,
    createdAt: raw.createdAt,
    isTest: raw.isTest,
    duplicateCallbackIgnored: raw.duplicateCallbackIgnored,
  };
}

export const mockPayService: PayService = {
  async resolveLink(link) {
    await delay(400);
    return findTarget(link);
  },

  async startPayment(input) {
    await delay(500);

    // Idempotency: the same key always means the same payment.
    const existing = store.attempts.find((a) => a.idempotencyKey === input.idempotencyKey);
    if (existing) {
      const sameAmount = input.kind === 'request' || existing.amountMinor === input.amountMinor;
      if (existing.targetToken !== input.token || existing.providerId !== input.providerId || !sameAmount) {
        throw new Error('idempotency_conflict');
      }
      return toPublic(sync(existing));
    }

    const target = findTarget({ type: input.kind, token: input.token });
    const provider = target.acceptedProviders.find((p) => p.id === input.providerId);
    if (!provider) {
      throw new Error('provider_not_accepted');
    }

    // The server decides the amount of a fixed request; the app's number is ignored.
    const amountMinor = target.request ? target.request.amountMinor : input.amountMinor;
    if (
      !Number.isSafeInteger(amountMinor) ||
      amountMinor <= 0 ||
      amountMinor > MAX_PAYMENT_MINOR
    ) {
      throw new Error('invalid_amount');
    }

    // Before a second try on a fixed request, the earlier attempt must be settled as failed.
    if (target.request) {
      const inFlight = store.attempts.some(
        (a) => a.targetToken === input.token && sync(a).status !== 'failed',
      );
      if (inFlight) {
        throw new Error('attempt_in_progress');
      }
    }

    store.counters.transaction += 1;
    store.counters.attempt += 1;
    const now = new Date().toISOString();

    const transaction: Transaction = {
      id: `tx-${store.counters.transaction}`,
      direction: 'paid',
      counterpartyName: target.receiverName,
      amountMinor,
      currency: 'ETB',
      status: 'pending',
      providerName: provider.name,
      createdAt: now,
      reference: `JOP-TEST-${String(store.counters.transaction).padStart(4, '0')}`,
      isTest: true,
      confirmedAt: null,
    };
    store.transactions = [transaction, ...store.transactions];
    recordHistory(transaction.id, { kind: 'initiated', at: now });

    const raw: RawAttempt = {
      id: `att-${store.counters.attempt}`,
      status: 'processing',
      pendingReason: null,
      receiverName: target.receiverName,
      amountMinor,
      currency: 'ETB',
      providerName: provider.name,
      transactionId: transaction.id,
      createdAt: now,
      isTest: true,
      duplicateCallbackIgnored: false,
      kind: input.kind,
      targetToken: input.token,
      providerId: provider.id,
      idempotencyKey: input.idempotencyKey,
      scenario: input.scenario,
    };
    store.attempts = [raw, ...store.attempts];
    return toPublic(raw);
  },

  async getAttempt(id) {
    await delay(200);
    const raw = store.attempts.find((a) => a.id === id);
    if (!raw) {
      throw new Error('not_found');
    }
    return toPublic(sync(raw));
  },

  async getReceipt(transactionId) {
    await delay(300);
    const tx = store.transactions.find((t) => t.id === transactionId);
    if (!tx) {
      throw new Error('not_found');
    }
    // A receipt exists only after the payment has been verified as confirmed.
    if (tx.status !== 'confirmed') {
      throw new Error('not_confirmed');
    }
    const suffix = tx.reference.replace(/^JOP-TEST-/, '');
    const receipt: Receipt = {
      id: `rcp-${tx.id}`,
      reference: `JOP-RCP-${suffix}`,
      transactionId: tx.id,
      direction: tx.direction,
      counterpartyName: tx.counterpartyName,
      amountMinor: tx.amountMinor,
      currency: tx.currency,
      providerName: tx.providerName,
      providerReference: providerReferenceFor(tx.reference),
      confirmedAt: tx.confirmedAt ?? tx.createdAt,
      isTest: tx.isTest,
    };
    return receipt;
  },

  async listDemoReceivers() {
    await delay(150);
    return DEMO_RECEIVERS.map((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      token: d.token,
      amountMinor: d.request?.amountMinor ?? null,
      paid: d.kind === 'request' && store.demoPaid.has(d.token),
    }));
  },
};
__JOP_EOF__

write_file "src/services/mock/test-tools.ts"
cat > "src/services/mock/test-tools.ts" <<'__JOP_EOF__'
import { currentCycleNumber } from '@/lib/collections';
import { MAX_REQUEST_MINOR } from '@/lib/limits';
import { normalizeEthiopianPhone } from '@/lib/phone';
import type { TestToolsService } from '@/services/types';
import type { Transaction } from '@/types/domain';

import {
  assertCanManage,
  contributionsOf,
  findCollection,
  membersOf,
} from './collections-service';
import { delay, withDerivedStatus } from './helpers';
import { addReceivedTransaction, settleTransaction } from './ledger';
import { recordHistory, store, type RawContribution } from './store';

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
      confirmedAt: new Date().toISOString(),
    };

    store.transactions = [transaction, ...store.transactions];
    recordHistory(transaction.id, { kind: 'initiated', at: transaction.createdAt });
    recordHistory(transaction.id, { kind: 'confirmed', at: transaction.createdAt });
    store.requests = store.requests.map((r) =>
      r.id === requestId
        ? { ...r, status: 'paid', transactionId: transaction.id }
        : r,
    );
  },

  async simulateContribution(input) {
    await delay(700);
    assertCanManage();
    const collection = findCollection(input.collectionId);
    const members = membersOf(collection.id);

    let name: string;
    let phone: string;
    let contributorId: string | null = null;
    let cycle: number | null = null;
    let amountMinor: number;

    if (collection.kind === 'iqub') {
      amountMinor = collection.contributionMinor ?? 0;
      cycle = currentCycleNumber(collection, members.length, new Date());
      if (cycle === null) {
        throw new Error('no_members');
      }
      const byId = input.contributorId
        ? members.find((m) => m.id === input.contributorId)
        : undefined;
      if (input.contributorId && !byId) {
        throw new Error('not_found');
      }
      const typedPhone = input.phone ? normalizeEthiopianPhone(input.phone) : null;
      if (!byId && typedPhone === null) {
        throw new Error('invalid_phone');
      }
      // A payer whose phone matches a member is that member; anyone else is unassigned.
      const member = byId ?? members.find((m) => m.phone === typedPhone);
      name = member?.name ?? (input.name?.trim() || 'Unknown payer');
      phone = member?.phone ?? (typedPhone as string);
      contributorId = member?.id ?? null;

      if (contributorId) {
        const covered = contributionsOf(collection.id).some(
          (c) =>
            c.contributorId === contributorId &&
            c.cycle === cycle &&
            (c.status === 'confirmed' || c.status === 'pending'),
        );
        if (covered) {
          throw new Error('conflict');
        }
      }
    } else {
      amountMinor = input.amountMinor ?? 0;
      if (
        !Number.isSafeInteger(amountMinor) ||
        amountMinor <= 0 ||
        amountMinor > MAX_REQUEST_MINOR
      ) {
        throw new Error('invalid_amount');
      }
      const typedPhone = input.phone ? normalizeEthiopianPhone(input.phone) : null;
      if (typedPhone === null) {
        throw new Error('invalid_phone');
      }
      name = input.name?.trim() || 'Guest contributor';
      phone = typedPhone;
    }

    const transaction = addReceivedTransaction({
      counterpartyName: name,
      amountMinor,
      status: input.outcome,
    });

    store.counters.contribution += 1;
    const contribution: RawContribution = {
      id: `con-${store.counters.contribution}`,
      collectionId: collection.id,
      transactionId: transaction.id,
      contributorId,
      contributorName: name,
      contributorPhone: phone,
      cycle,
      amountMinor,
      currency: 'ETB',
      status: input.outcome,
      createdAt: new Date().toISOString(),
    };
    store.contributions = [contribution, ...store.contributions];
  },

  async resolveContribution(contributionId, outcome) {
    await delay(500);
    assertCanManage();
    const contribution = store.contributions.find((c) => c.id === contributionId);
    if (!contribution) {
      throw new Error('not_found');
    }
    // Only a pending contribution can still change; a settled one never flips.
    if (contribution.status !== 'pending') {
      throw new Error('conflict');
    }
    store.contributions = store.contributions.map((c) =>
      c.id === contributionId ? { ...c, status: outcome } : c,
    );
    settleTransaction(contribution.transactionId, outcome);
  },
};
__JOP_EOF__

write_file "src/services/mock/ledger.ts"
cat > "src/services/mock/ledger.ts" <<'__JOP_EOF__'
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
__JOP_EOF__

write_file "src/services/mock/collections-service.ts"
cat > "src/services/mock/collections-service.ts" <<'__JOP_EOF__'
import {
  buildCycleSummary,
  careFundSummary,
  currentCycleNumber,
  cycleDate,
  memberCycleStatus,
} from '@/lib/collections';
import {
  IQUB_START_OFFSET_DAYS,
  MAX_COLLECTION_DESCRIPTION_LENGTH,
  MAX_IQUB_MEMBERS,
  MAX_NAME_LENGTH,
  MAX_REQUEST_MINOR,
  MIN_NAME_LENGTH,
} from '@/lib/limits';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { addDays } from '@/lib/collections';
import { startOfDay } from '@/lib/time';
import type { CollectionsService } from '@/services/types';
import type {
  Collection,
  CollectionListItem,
  Contribution,
  Contributor,
  CycleSummary,
  IqubFrequency,
  WorkspaceRole,
} from '@/types/domain';

import { mockWorkspace } from './data';
import { delay, randomToken } from './helpers';
import { store, type RawContribution } from './store';

const MANAGE_ROLES: WorkspaceRole[] = ['owner', 'admin', 'collector'];
const VIEW_ROLES: WorkspaceRole[] = [...MANAGE_ROLES, 'viewer'];
const FREQUENCIES: IqubFrequency[] = ['weekly', 'biweekly', 'monthly'];

// The mock repeats every permission and validation check on each call, because
// the real server must never trust the app to have hidden a button or checked a form.
export function assertCanView(): void {
  if (!VIEW_ROLES.includes(mockWorkspace.role)) {
    throw new Error('forbidden');
  }
}

export function assertCanManage(): void {
  if (!MANAGE_ROLES.includes(mockWorkspace.role)) {
    throw new Error('forbidden');
  }
}

export function canManage(): boolean {
  return MANAGE_ROLES.includes(mockWorkspace.role);
}

function checkName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH) {
    throw new Error('invalid_name');
  }
  return trimmed;
}

function checkDescription(description: string): string {
  const trimmed = description.trim();
  if (trimmed.length > MAX_COLLECTION_DESCRIPTION_LENGTH) {
    throw new Error('invalid_text');
  }
  return trimmed;
}

function checkAmount(amountMinor: number): void {
  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor <= 0 ||
    amountMinor > MAX_REQUEST_MINOR
  ) {
    throw new Error('invalid_amount');
  }
}

export function findCollection(id: string): Collection {
  const collection = store.collections.find((c) => c.id === id);
  if (!collection) {
    throw new Error('not_found');
  }
  return collection;
}

export function membersOf(collectionId: string): Contributor[] {
  return store.members[collectionId] ?? [];
}

/** Contributions without the server-only fields. */
export function contributionsOf(collectionId: string): Contribution[] {
  return store.contributions
    .filter((c) => c.collectionId === collectionId)
    .map(toPublic);
}

function toPublic(raw: RawContribution): Contribution {
  const { collectionId: _collectionId, transactionId: _transactionId, ...rest } = raw;
  return rest;
}

function payoutKey(collectionId: string, cycle: number): string {
  return `${collectionId}:${cycle}`;
}

function cycleSummaryFor(collection: Collection, cycle: number, now: Date): CycleSummary {
  const members = membersOf(collection.id);
  return buildCycleSummary({
    collection,
    members,
    contributions: contributionsOf(collection.id),
    cycle,
    currentCycle: currentCycleNumber(collection, members.length, now),
    payoutRecordedAt: store.payouts[payoutKey(collection.id, cycle)] ?? null,
    now,
  });
}

export const mockCollectionsService: CollectionsService = {
  async list() {
    await delay();
    assertCanView();
    const now = new Date();

    const items: CollectionListItem[] = [...store.collections]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((collection) => {
        if (collection.kind === 'care_fund') {
          const summary = careFundSummary(collection, contributionsOf(collection.id));
          return {
            collection,
            careFund: {
              confirmedMinor: summary.confirmedMinor,
              targetMinor: summary.targetMinor,
              progressPercent: summary.progressPercent,
            },
            iqub: null,
          };
        }
        const members = membersOf(collection.id);
        const current = currentCycleNumber(collection, members.length, now);
        const summary = current ? cycleSummaryFor(collection, current, now) : null;
        return {
          collection,
          careFund: null,
          iqub: {
            cycle: current,
            cycleCount: members.length,
            paidCount: summary?.paidCount ?? 0,
            memberCount: members.length,
          },
        };
      });

    return { items, canManage: canManage() };
  },

  async get(id) {
    await delay();
    assertCanView();
    const collection = findCollection(id);
    const now = new Date();

    if (collection.kind === 'care_fund') {
      const contributions = contributionsOf(id).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
      return {
        kind: 'care_fund' as const,
        collection,
        summary: careFundSummary(collection, contributions),
        contributions,
        canManage: canManage(),
      };
    }

    const members = membersOf(id);
    const contributions = contributionsOf(id);
    const current = currentCycleNumber(collection, members.length, now);
    const cycles: CycleSummary[] = [];
    if (current !== null) {
      for (let n = current; n >= 1; n -= 1) {
        cycles.push(cycleSummaryFor(collection, n, now));
      }
    }
    const cycle = cycles[0] ?? null;
    const dueDate = current !== null ? cycleDate(collection, current) : null;

    return {
      kind: 'iqub' as const,
      collection,
      cycleCount: members.length,
      cycle,
      members: members.map((contributor) => ({
        contributor,
        status:
          current !== null && dueDate !== null
            ? memberCycleStatus(contributor.id, current, contributions, dueDate, now)
            : ('due' as const),
        pendingContributionId:
          contributions.find(
            (c) =>
              c.contributorId === contributor.id &&
              c.cycle === current &&
              c.status === 'pending',
          )?.id ?? null,
      })),
      cycles,
      unassigned: contributions
        .filter(
          (c) =>
            c.contributorId === null &&
            (c.status === 'confirmed' || c.status === 'pending'),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      canManage: canManage(),
    };
  },

  async createCareFund(input) {
    await delay(500);
    assertCanManage();
    const name = checkName(input.name);
    const description = checkDescription(input.description);
    if (input.targetMinor !== null) {
      checkAmount(input.targetMinor);
    }

    store.counters.collection += 1;
    const collection: Collection = {
      id: `col-${store.counters.collection}`,
      kind: 'care_fund',
      name,
      description,
      token: randomToken('col'),
      createdAt: new Date().toISOString(),
      isTest: true,
      targetMinor: input.targetMinor,
      contributionMinor: null,
      frequency: null,
      startDate: null,
    };
    store.collections = [collection, ...store.collections];
    store.members[collection.id] = [];
    return collection;
  },

  async createIqub(input) {
    await delay(500);
    assertCanManage();
    const name = checkName(input.name);
    const description = checkDescription(input.description);
    checkAmount(input.contributionMinor);
    if (!FREQUENCIES.includes(input.frequency)) {
      throw new Error('invalid_frequency');
    }
    if (!(IQUB_START_OFFSET_DAYS as readonly number[]).includes(input.startInDays)) {
      throw new Error('invalid_start');
    }

    store.counters.collection += 1;
    const start = addDays(startOfDay(new Date()), input.startInDays);
    const collection: Collection = {
      id: `col-${store.counters.collection}`,
      kind: 'iqub',
      name,
      description,
      token: randomToken('col'),
      createdAt: new Date().toISOString(),
      isTest: true,
      targetMinor: null,
      contributionMinor: input.contributionMinor,
      frequency: input.frequency,
      startDate: start.toISOString(),
    };
    store.collections = [collection, ...store.collections];
    store.members[collection.id] = [];
    return collection;
  },

  async addMember(collectionId, input) {
    await delay(400);
    assertCanManage();
    const collection = findCollection(collectionId);
    if (collection.kind !== 'iqub') {
      throw new Error('not_an_iqub');
    }
    const name = checkName(input.name);
    const phone = normalizeEthiopianPhone(input.phone);
    if (phone === null) {
      throw new Error('invalid_phone');
    }
    const members = membersOf(collectionId);
    if (members.length >= MAX_IQUB_MEMBERS) {
      throw new Error('too_many_members');
    }
    if (members.some((m) => m.phone === phone)) {
      throw new Error('duplicate_member');
    }

    store.counters.contributor += 1;
    const member: Contributor = {
      id: `mem-${store.counters.contributor}`,
      name,
      phone,
    };
    store.members[collectionId] = [...members, member];
    return member;
  },

  async assignContribution(collectionId, contributionId, contributorId) {
    await delay(350);
    assertCanManage();
    findCollection(collectionId);
    const contribution = store.contributions.find(
      (c) => c.id === contributionId && c.collectionId === collectionId,
    );
    const member = membersOf(collectionId).find((m) => m.id === contributorId);
    if (!contribution || !member) {
      throw new Error('not_found');
    }
    if (
      contribution.contributorId !== null ||
      (contribution.status !== 'confirmed' && contribution.status !== 'pending')
    ) {
      throw new Error('conflict');
    }
    // A member can have only one paid or pending contribution per cycle.
    const alreadyCovered = store.contributions.some(
      (c) =>
        c.collectionId === collectionId &&
        c.contributorId === member.id &&
        c.cycle === contribution.cycle &&
        (c.status === 'confirmed' || c.status === 'pending'),
    );
    if (alreadyCovered) {
      throw new Error('conflict');
    }

    store.contributions = store.contributions.map((c) =>
      c.id === contributionId
        ? {
            ...c,
            contributorId: member.id,
            contributorName: member.name,
            contributorPhone: member.phone,
          }
        : c,
    );
  },

  async recordPayout(collectionId, cycle) {
    await delay(350);
    assertCanManage();
    const collection = findCollection(collectionId);
    if (collection.kind !== 'iqub') {
      throw new Error('not_an_iqub');
    }
    const members = membersOf(collectionId);
    const current = currentCycleNumber(collection, members.length, new Date());
    if (current === null || !Number.isInteger(cycle) || cycle < 1 || cycle > current) {
      throw new Error('invalid_cycle');
    }
    const key = payoutKey(collectionId, cycle);
    if (store.payouts[key]) {
      throw new Error('conflict');
    }
    store.payouts[key] = new Date().toISOString();
  },
};
__JOP_EOF__

write_file "src/components/ui/index.ts"
cat > "src/components/ui/index.ts" <<'__JOP_EOF__'
export { AppButton, type AppButtonProps } from './app-button';
export { AppCard, type AppCardProps } from './app-card';
export { AppHeader, type AppHeaderProps } from './app-header';
export { AppInput, type AppInputProps } from './app-input';
export { CurrencyText, type CurrencyTextProps } from './currency-text';
export { EmptyState, type EmptyStateProps } from './empty-state';
export { ErrorState, type ErrorStateProps } from './error-state';
export { IconCircle, type IconCircleProps } from './icon-circle';
export { ListRow, type ListRowProps } from './list-row';
export {
  LoadingIndicator,
  type LoadingIndicatorProps,
} from './loading-indicator';
export {
  ScreenContainer,
  type ScreenContainerProps,
} from './screen-container';
export { ChoiceChips, type ChoiceChipsProps } from './choice-chips';
export {
  ConfirmationDialog,
  type ConfirmationDialogProps,
} from './confirmation-dialog';
export { ProgressBar, type ProgressBarProps } from './progress-bar';
export { QrCode, type QrCodeProps } from './qr-code';
export { SectionHeader, type SectionHeaderProps } from './section-header';
export {
  StatusBadge,
  type BadgeStatus,
  type PaymentStatus,
  type StatusBadgeProps,
} from './status-badge';
export { TestBadge, TestBanner } from './test-badge';
__JOP_EOF__

write_file "src/components/ui/status-badge.tsx"
cat > "src/components/ui/status-badge.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PaymentStatus } from '@/types/domain';

export type { PaymentStatus };

/**
 * Payment statuses plus "cancelled" (payment requests) and "late" / "due"
 * (Iqub members).
 */
export type BadgeStatus = PaymentStatus | 'cancelled' | 'late' | 'due';

type IconName = ComponentProps<typeof Ionicons>['name'];

type StatusStyle = {
  icon: IconName;
  /** Used for the tinted background and the icon. */
  tone: ThemeColor;
  /** Darker variant used for the text so contrast stays readable. */
  textTone: ThemeColor;
};

// Color is never the only signal: every status also has its own icon and label.
const STATUS_STYLES: Record<BadgeStatus, StatusStyle> = {
  confirmed: { icon: 'checkmark-circle', tone: 'success', textTone: 'successText' },
  pending: { icon: 'time-outline', tone: 'warning', textTone: 'warningText' },
  failed: { icon: 'close-circle', tone: 'danger', textTone: 'dangerText' },
  expired: { icon: 'hourglass-outline', tone: 'muted', textTone: 'textSecondary' },
  reversed: { icon: 'arrow-undo-outline', tone: 'danger', textTone: 'dangerText' },
  cancelled: { icon: 'ban-outline', tone: 'muted', textTone: 'textSecondary' },
  late: { icon: 'alarm-outline', tone: 'danger', textTone: 'dangerText' },
  due: { icon: 'ellipse-outline', tone: 'muted', textTone: 'textSecondary' },
};

export type StatusBadgeProps = {
  status: BadgeStatus;
  /** Overrides the translated label. */
  label?: string;
  size?: 'sm' | 'md';
};

export function StatusBadge({ status, label, size = 'md' }: StatusBadgeProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const config = STATUS_STYLES[status];
  const text = label ?? t(`status.${status}`);
  const isSmall = size === 'sm';

  return (
    <View
      accessible
      accessibilityLabel={text}
      style={[
        styles.badge,
        isSmall ? styles.small : styles.medium,
        // Hex color + "26" alpha gives a soft tint of the status color.
        { backgroundColor: `${theme[config.tone]}26` },
      ]}
    >
      <Ionicons
        name={config.icon}
        size={isSmall ? 14 : 16}
        color={theme[config.tone]}
      />
      <ThemedText
        type={isSmall ? 'small' : 'smallBold'}
        themeColor={config.textTone}
        style={isSmall ? styles.smallText : undefined}
      >
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    gap: Spacing.one,
  },
  medium: {
    paddingHorizontal: Spacing.two + Spacing.one,
    paddingVertical: Spacing.one + Spacing.half,
  },
  small: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half + 1,
  },
  smallText: {
    fontWeight: '600',
    lineHeight: 16,
  },
});
__JOP_EOF__

write_file "src/components/ui/progress-bar.tsx"
cat > "src/components/ui/progress-bar.tsx" <<'__JOP_EOF__'
import { StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ProgressBarProps = {
  /** 0 to 100. */
  percent: number;
  /** Read aloud by screen readers, for example "30% of the goal". */
  label: string;
};

export function ProgressBar({ percent, label }: ProgressBarProps) {
  const theme = useTheme();
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: clamped }}
      style={[styles.track, { backgroundColor: theme.border }]}
    >
      <View
        style={[
          styles.fill,
          { width: `${clamped}%`, backgroundColor: theme.primary },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 10,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
});
__JOP_EOF__

write_file "src/features/pay/pay-screen.tsx"
cat > "src/features/pay/pay-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  AppInput,
  CurrencyText,
  IconCircle,
  ListRow,
  ScreenContainer,
  SectionHeader,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/money';
import { parsePaymentLink } from '@/lib/payment-links';
import { services } from '@/services';
import type { DemoReceiver } from '@/types/domain';

export default function PayScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();

  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(true);
  const [scanError, setScanError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string | undefined>();
  const [demo, setDemo] = useState<DemoReceiver[]>([]);
  // Stops one QR from being handled many times while it stays in view.
  const locked = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      locked.current = false;
      services.pay
        .listDemoReceivers()
        .then(setDemo)
        .catch(() => undefined);
      return () => setFocused(false);
    }, []),
  );

  function openTarget(kind: 'receiver' | 'request' | 'collection', token: string) {
    if (kind === 'collection') {
      setScanError(t('pay.collectionLater'));
      setLinkError(t('pay.collectionLater'));
      setTimeout(() => {
        locked.current = false;
        setScanError(null);
      }, 3500);
      return;
    }
    router.push({ pathname: '/pay/confirm', params: { kind, token } });
  }

  function handleScanned({ data }: { data: string }) {
    if (locked.current) {
      return;
    }
    locked.current = true;

    const parsed = parsePaymentLink(data);
    if (!parsed) {
      setScanError(t('pay.invalidCode'));
      setTimeout(() => {
        locked.current = false;
        setScanError(null);
      }, 2500);
      return;
    }
    openTarget(parsed.type, parsed.token);
  }

  function handleLink() {
    const parsed = parsePaymentLink(link);
    if (!parsed) {
      setLinkError(t('pay.invalidCode'));
      return;
    }
    setLinkError(undefined);
    openTarget(parsed.type, parsed.token);
  }

  const granted = permission?.granted === true;
  const canAskAgain = permission?.canAskAgain !== false;

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('pay.title')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <TestBanner />

      {granted ? (
        <View style={styles.cameraBlock}>
          <View style={styles.cameraFrame}>
            {focused ? (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleScanned}
              />
            ) : null}
            <View pointerEvents="none" style={styles.overlay}>
              <View style={styles.target} />
            </View>
          </View>
          {scanError ? (
            <ThemedText
              type="smallBold"
              themeColor="dangerText"
              style={styles.center}
              accessibilityRole="alert"
            >
              {scanError}
            </ThemedText>
          ) : (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {t('pay.scanHint')}
            </ThemedText>
          )}
        </View>
      ) : (
        <AppCard style={styles.permissionCard}>
          <IconCircle name="camera-outline" size={56} />
          <ThemedText type="subtitle" style={styles.center}>
            {t('pay.cameraNeededTitle')}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {t('pay.cameraNeededBody')}
          </ThemedText>
          {permission === null ? null : canAskAgain ? (
            <AppButton
              title={t('pay.allowCamera')}
              icon="camera-outline"
              onPress={() => void requestPermission()}
            />
          ) : (
            <AppButton
              title={t('pay.openSettings')}
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          )}
        </AppCard>
      )}

      <View style={styles.section}>
        <SectionHeader title={t('pay.pasteTitle')} />
        <AppInput
          label={t('pay.pasteLabel')}
          placeholder={t('pay.pastePlaceholder')}
          value={link}
          onChangeText={(value) => {
            setLink(value);
            setLinkError(undefined);
          }}
          error={linkError}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <AppButton
          title={t('pay.continue')}
          variant="secondary"
          disabled={link.trim().length === 0}
          onPress={handleLink}
        />
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('pay.demoTitle')} />
        <ThemedText type="small" themeColor="textSecondary">
          {t('pay.demoBody')}
        </ThemedText>
        <AppCard padded={false}>
          {demo.map((receiver, index) => (
            <ListRow
              key={receiver.id}
              showDivider={index < demo.length - 1}
              onPress={receiver.paid ? undefined : () => openTarget(receiver.kind, receiver.token)}
              leading={<IconCircle name="storefront-outline" size={44} />}
              title={
                <View style={styles.titleRow}>
                  <ThemedText style={styles.title} numberOfLines={1}>
                    {receiver.name}
                  </ThemedText>
                  <TestBadge />
                </View>
              }
              subtitle={
                receiver.paid
                  ? t('pay.demoPaid')
                  : receiver.amountMinor === null
                    ? t('pay.demoAnyAmount')
                    : t('pay.demoFixed', { amount: formatMoney(receiver.amountMinor) })
              }
              trailing={
                receiver.paid ? (
                  <Ionicons name="checkmark-circle" size={22} color={theme.success} />
                ) : (
                  <Ionicons name="chevron-forward" size={20} color={theme.muted} />
                )
              }
            />
          ))}
        </AppCard>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cameraBlock: {
    gap: Spacing.three,
  },
  cameraFrame: {
    width: '100%',
    aspectRatio: 1,
    maxHeight: 360,
    alignSelf: 'center',
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  target: {
    width: '62%',
    aspectRatio: 1,
    borderRadius: Radius.lg,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  center: {
    textAlign: 'center',
  },
  permissionCard: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  section: {
    gap: Spacing.three,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
});
__JOP_EOF__

write_file "src/features/payments/payments-screen.tsx"
cat > "src/features/payments/payments-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  IconCircle,
  ListRow,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type HubItem = {
  key: 'pay' | 'receive' | 'request' | 'collections' | 'providers';
  icon: IconName;
  /** Items without a route are built in later steps and show a "Soon" pill. */
  route?: Href;
};

const ITEMS: HubItem[] = [
  { key: 'pay', icon: 'scan-outline', route: '/pay' },
  { key: 'receive', icon: 'qr-code-outline', route: '/receive' },
  { key: 'request', icon: 'document-text-outline', route: '/receive/new' },
  { key: 'collections', icon: 'people-outline', route: '/collections' },
  { key: 'providers', icon: 'card-outline', route: '/providers' },
];

export default function PaymentsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();

  return (
    <ScreenContainer>
      <View style={styles.heading}>
        <ThemedText type="title">{t('payments.title')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('payments.subtitle')}</ThemedText>
      </View>

      <TestBanner />

      <AppCard padded={false}>
        {ITEMS.map((item, index) => {
          const route = item.route;

          return (
            <ListRow
              key={item.key}
              showDivider={index < ITEMS.length - 1}
              leading={<IconCircle name={item.icon} size={44} />}
              title={t(`payments.${item.key}`)}
              subtitle={t(`payments.${item.key}Body`)}
              onPress={route ? () => router.push(route) : undefined}
              accessibilityLabel={t(`payments.${item.key}`)}
              trailing={
                route ? (
                  <Ionicons name="chevron-forward" size={20} color={theme.muted} />
                ) : (
                  <View
                    style={[styles.soon, { borderColor: theme.border }]}
                  >
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('common.comingSoon')}
                    </ThemedText>
                  </View>
                )
              }
            />
          );
        })}
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: {
    gap: Spacing.one,
  },
  soon: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
});
__JOP_EOF__

write_file "src/features/home/home-screen.tsx"
cat > "src/features/home/home-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { HomeHeader } from './home-header';
import { PaymentMethods } from './payment-methods';
import { QuickActions, type QuickActionKey } from './quick-actions';
import { RecentActivity } from './recent-activity';
import { SummaryCard } from './summary-card';
import { useHomeData } from './use-home-data';
import { WeeklyOverview } from './weekly-overview';

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { state, refreshing, reload, refresh } = useHomeData();

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false}>
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false}>
        <ErrorState
          title={t('home.errorTitle')}
          description={t('home.errorBody')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const { user, workspace, summary, recent, weekly, providers, unreadCount } =
    state.data;

  const QUICK_ROUTES: Record<QuickActionKey, Href> = {
    pay: '/pay',
    receive: '/receive',
    request: '/receive/new',
    collections: '/collections',
  };

  function handleQuickAction(key: QuickActionKey) {
    router.push(QUICK_ROUTES[key]);
  }

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={refresh}>
      <HomeHeader
        name={user.fullName}
        workspaceName={workspace.name}
        unreadCount={unreadCount}
      />

      <TestBanner />

      <SummaryCard summary={summary} />

      {summary.pendingCount > 0 ? (
        <AppCard
          onPress={() =>
            router.push({ pathname: '/activity', params: { filter: 'pending' } })
          }
          accessibilityLabel={t('home.needsAttention')}
          style={[styles.attention, { borderColor: theme.warning }]}
        >
          <View style={[styles.attentionIcon, { backgroundColor: `${theme.warning}26` }]}>
            <Ionicons name="alert-circle-outline" size={24} color={theme.warning} />
          </View>
          <View style={styles.attentionText}>
            <ThemedText type="smallBold">{t('home.needsAttention')}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t('home.pendingBody', { value: summary.pendingCount })}
            </ThemedText>
          </View>
        </AppCard>
      ) : null}

      <View style={{ gap: Spacing.three }}>
        <SectionHeader title={t('home.quickActions')} />
        <QuickActions onPress={handleQuickAction} />
      </View>

      <RecentActivity
        transactions={recent}
        onSeeAll={() => router.push('/activity')}
        onOpenTransaction={(id) =>
          router.push({ pathname: '/transaction/[id]', params: { id } })
        }
      />

      <PaymentMethods providers={providers} />

      <WeeklyOverview totals={weekly} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  attention: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  attentionIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionText: {
    flex: 1,
    gap: Spacing.half,
  },
});
__JOP_EOF__

write_file "src/features/collections/use-collections.ts"
cat > "src/features/collections/use-collections.ts" <<'__JOP_EOF__'
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { CollectionListItem } from '@/types/domain';

export type CollectionsState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; items: CollectionListItem[]; canManage: boolean };

export function useCollections() {
  const [state, setState] = useState<CollectionsState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'silent') => {
    if (mode === 'refresh') {
      setRefreshing(true);
    } else if (mode === 'initial') {
      setState({ status: 'loading' });
    }
    try {
      const { items, canManage } = await services.collections.list();
      if (mounted.current) {
        hasData.current = true;
        setState({ status: 'ready', items, canManage });
      }
    } catch (error) {
      if (mounted.current && mode !== 'silent') {
        setState({
          status: 'error',
          code: error instanceof Error ? error.message : 'failed',
        });
      }
    } finally {
      if (mounted.current) {
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(hasData.current ? 'silent' : 'initial');
    }, [load]),
  );

  return {
    state,
    refreshing,
    reload: () => load('initial'),
    refresh: () => load('refresh'),
  };
}
__JOP_EOF__

write_file "src/features/collections/use-collection.ts"
cat > "src/features/collections/use-collection.ts" <<'__JOP_EOF__'
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { SimulateContributionInput } from '@/services/types';
import type { CollectionDetail } from '@/types/domain';

export type CollectionState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; detail: CollectionDetail };

export function useCollection(id: string) {
  const [state, setState] = useState<CollectionState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent') => {
      if (mode === 'refresh') {
        setRefreshing(true);
      } else if (mode === 'initial') {
        setState({ status: 'loading' });
      }
      try {
        const detail = await services.collections.get(id);
        if (mounted.current) {
          hasData.current = true;
          setState({ status: 'ready', detail });
        }
      } catch (error) {
        if (mounted.current && mode !== 'silent') {
          setState({
            status: 'error',
            code: error instanceof Error ? error.message : 'failed',
          });
        }
      } finally {
        if (mounted.current) {
          setRefreshing(false);
        }
      }
    },
    [id],
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(hasData.current ? 'silent' : 'initial');
    }, [load]),
  );

  /** Runs a change, then reloads. Returns true when it worked. */
  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setErrorCode(null);
      let ok = true;
      try {
        await action();
      } catch (error) {
        ok = false;
        if (mounted.current) {
          setErrorCode(error instanceof Error ? error.message : 'failed');
        }
      }
      // Reload either way, so a refused change is replaced by the current truth.
      await load('silent');
      if (mounted.current) {
        setBusy(false);
      }
      return ok;
    },
    [load],
  );

  return {
    state,
    refreshing,
    busy,
    errorCode,
    reload: () => load('initial'),
    refresh: () => load('refresh'),
    addMember: (name: string, phone: string) =>
      run(() => services.collections.addMember(id, { name, phone })),
    assign: (contributionId: string, contributorId: string) =>
      run(() => services.collections.assignContribution(id, contributionId, contributorId)),
    recordPayout: (cycle: number) =>
      run(() => services.collections.recordPayout(id, cycle)),
    simulate: (input: Omit<SimulateContributionInput, 'collectionId'>) =>
      run(() => services.testTools.simulateContribution({ ...input, collectionId: id })),
    resolve: (contributionId: string, outcome: 'confirmed' | 'failed') =>
      run(() => services.testTools.resolveContribution(contributionId, outcome)),
  };
}
__JOP_EOF__

write_file "src/features/collections/collection-card.tsx"
cat > "src/features/collections/collection-card.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppCard, IconCircle, ProgressBar, TestBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/money';
import type { CollectionListItem } from '@/types/domain';

export type CollectionCardProps = {
  item: CollectionListItem;
  onPress: () => void;
};

export function CollectionCard({ item, onPress }: CollectionCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { collection, careFund, iqub } = item;

  let summary: string;
  let percent: number | null = null;

  if (careFund) {
    percent = careFund.progressPercent;
    summary =
      careFund.targetMinor !== null
        ? t('collections.cardCareFund', {
            amount: formatMoney(careFund.confirmedMinor),
            target: formatMoney(careFund.targetMinor),
            percent: careFund.progressPercent ?? 0,
          })
        : t('collections.cardCareFundNoTarget', {
            amount: formatMoney(careFund.confirmedMinor),
          });
  } else if (iqub && iqub.cycle !== null) {
    summary = t('collections.cardIqub', {
      cycle: iqub.cycle,
      count: iqub.cycleCount,
      paid: iqub.paidCount,
      members: iqub.memberCount,
    });
  } else {
    summary = t('collections.cardIqubEmpty');
  }

  return (
    <AppCard
      onPress={onPress}
      accessibilityLabel={`${collection.name}, ${summary}`}
      style={styles.card}
    >
      <View style={styles.header}>
        <IconCircle
          name={collection.kind === 'care_fund' ? 'heart-outline' : 'people-outline'}
          size={44}
        />
        <View style={styles.titles}>
          <View style={styles.titleRow}>
            <ThemedText type="subtitle" numberOfLines={1} style={styles.title}>
              {collection.name}
            </ThemedText>
            {collection.isTest ? <TestBadge /> : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t(`collections.kind.${collection.kind}`)}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.muted} />
      </View>

      {percent !== null ? (
        <ProgressBar percent={percent} label={`${percent}%`} />
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {summary}
      </ThemedText>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three - Spacing.one,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  titles: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    flexShrink: 1,
  },
});
__JOP_EOF__

write_file "src/features/collections/collections-screen.tsx"
cat > "src/features/collections/collections-screen.tsx" <<'__JOP_EOF__'
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  AppButton,
  AppCard,
  AppHeader,
  EmptyState,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';

import { CollectionCard } from './collection-card';
import { useCollections } from './use-collections';

export default function CollectionsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { state, refreshing, reload, refresh } = useCollections();

  const header = (
    <AppHeader
      title={t('collections.title')}
      onBack={() => router.back()}
      backLabel={t('common.back')}
    />
  );

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <ErrorState
          title={t('home.errorTitle')}
          description={t(`collections.errors.${state.code}`, {
            defaultValue: t('collections.loadError'),
          })}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const { items, canManage } = state;

  return (
    <ScreenContainer hasTabBar={false} refreshing={refreshing} onRefresh={refresh}>
      {header}

      <TestBanner />

      {canManage ? (
        <AppButton
          title={t('collections.newCollection')}
          icon="add-circle-outline"
          onPress={() => router.push('/collections/new')}
        />
      ) : null}

      {items.length === 0 ? (
        <AppCard>
          <EmptyState
            icon="people-outline"
            title={t('collections.emptyTitle')}
            description={t('collections.emptyBody')}
          />
        </AppCard>
      ) : (
        <View style={{ gap: Spacing.three }}>
          {items.map((item) => (
            <CollectionCard
              key={item.collection.id}
              item={item}
              onPress={() =>
                router.push({
                  pathname: '/collections/[id]',
                  params: { id: item.collection.id },
                })
              }
            />
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}
__JOP_EOF__

write_file "src/features/collections/new-collection-screen.tsx"
cat > "src/features/collections/new-collection-screen.tsx" <<'__JOP_EOF__'
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppHeader,
  AppInput,
  ChoiceChips,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import {
  IQUB_START_OFFSET_DAYS,
  MAX_COLLECTION_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_REQUEST_MINOR,
  MIN_NAME_LENGTH,
} from '@/lib/limits';
import { parseAmountToMinor } from '@/lib/money';
import { services } from '@/services';
import type { CollectionKind, IqubFrequency } from '@/types/domain';

const FREQUENCIES: IqubFrequency[] = ['weekly', 'biweekly', 'monthly'];

export default function NewCollectionScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const [kind, setKind] = useState<CollectionKind>('care_fund');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [target, setTarget] = useState('');
  const [contribution, setContribution] = useState('');
  const [frequency, setFrequency] = useState<IqubFrequency>('monthly');
  const [startInDays, setStartInDays] = useState<number>(0);

  const [nameError, setNameError] = useState<string | undefined>();
  const [amountError, setAmountError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  function amountProblem(minor: number | null): string | undefined {
    if (minor === null || minor <= 0 || minor > MAX_REQUEST_MINOR) {
      return t('collections.errors.invalid_amount');
    }
    return undefined;
  }

  async function handleCreate() {
    setSubmitError(undefined);

    const trimmed = name.trim();
    const nameIssue =
      trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH
        ? t('collections.errors.invalid_name')
        : undefined;
    setNameError(nameIssue);

    let issue: string | undefined;
    let targetMinor: number | null = null;
    let contributionMinor = 0;

    if (kind === 'care_fund') {
      if (target.trim() !== '') {
        targetMinor = parseAmountToMinor(target);
        issue = amountProblem(targetMinor);
      }
    } else {
      const minor = parseAmountToMinor(contribution);
      issue = amountProblem(minor);
      contributionMinor = minor ?? 0;
    }
    setAmountError(issue);

    if (nameIssue || issue) {
      return;
    }

    setSubmitting(true);
    try {
      const created =
        kind === 'care_fund'
          ? await services.collections.createCareFund({
              name,
              description,
              targetMinor,
            })
          : await services.collections.createIqub({
              name,
              description,
              contributionMinor,
              frequency,
              startInDays,
            });
      router.replace({ pathname: '/collections/[id]', params: { id: created.id } });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'failed';
      setSubmitError(
        t(`collections.errors.${code}`, { defaultValue: t('collections.errors.failed') }),
      );
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('collections.create.title')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <TestBanner />

      <ChoiceChips
        options={(['care_fund', 'iqub'] as const).map((value) => ({
          value,
          label: t(`collections.kind.${value}`),
        }))}
        value={kind}
        onChange={(value) => {
          setKind(value);
          setAmountError(undefined);
        }}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {t(`collections.kindHint.${kind}`)}
      </ThemedText>

      <AppInput
        label={t('collections.create.name')}
        placeholder={t(
          kind === 'care_fund'
            ? 'collections.create.namePlaceholderCareFund'
            : 'collections.create.namePlaceholderIqub',
        )}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setNameError(undefined);
        }}
        error={nameError}
        maxLength={MAX_NAME_LENGTH}
      />

      <AppInput
        label={`${t('collections.create.description')} (${t('collections.create.optional')})`}
        value={description}
        onChangeText={setDescription}
        maxLength={MAX_COLLECTION_DESCRIPTION_LENGTH}
        multiline
      />

      {kind === 'care_fund' ? (
        <AppInput
          label={`${t('collections.create.target')} (${t('collections.create.optional')})`}
          prefix="ETB"
          mode="amount"
          placeholder="0.00"
          value={target}
          onChangeText={(value) => {
            setTarget(value);
            setAmountError(undefined);
          }}
          helperText={t('collections.create.targetHint')}
          error={amountError}
        />
      ) : (
        <>
          <AppInput
            label={t('collections.create.contribution')}
            prefix="ETB"
            mode="amount"
            placeholder="0.00"
            value={contribution}
            onChangeText={(value) => {
              setContribution(value);
              setAmountError(undefined);
            }}
            error={amountError}
          />
          <ChoiceChips
            label={t('collections.create.frequency')}
            options={FREQUENCIES.map((value) => ({
              value,
              label: t(`collections.create.frequencyOptions.${value}`),
            }))}
            value={frequency}
            onChange={setFrequency}
          />
          <ChoiceChips
            label={t('collections.create.start')}
            options={IQUB_START_OFFSET_DAYS.map((days) => ({
              value: days as number,
              label: t(`collections.create.startOptions.d${days}`),
            }))}
            value={startInDays}
            onChange={setStartInDays}
          />
        </>
      )}

      {submitError ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={t('collections.create.submit')}
        size="lg"
        loading={submitting}
        onPress={handleCreate}
      />
    </ScreenContainer>
  );
}
__JOP_EOF__

write_file "src/features/collections/share-card.tsx"
cat > "src/features/collections/share-card.tsx" <<'__JOP_EOF__'
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppCard, QrCode } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { buildCollectionLink } from '@/lib/payment-links';
import { ShareActions } from '@/features/receive/share-actions';
import type { Collection } from '@/types/domain';

export type ShareCardProps = {
  collection: Collection;
};

export function ShareCard({ collection }: ShareCardProps) {
  const { t } = useTranslation();
  const link = buildCollectionLink(collection.token);

  return (
    <AppCard style={styles.card}>
      <ThemedText type="subtitle" style={styles.center}>
        {t('collections.detail.contributionLink')}
      </ThemedText>
      <QrCode value={link} size={180} label={t('collections.detail.contributionLink')} />
      <ShareActions
        link={link}
        message={t('collections.detail.shareMessage', { name: collection.name })}
      />
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {t('collections.detail.linkNote')}
      </ThemedText>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
  },
  center: {
    textAlign: 'center',
  },
});
__JOP_EOF__

write_file "src/features/collections/contribution-row.tsx"
cat > "src/features/collections/contribution-row.tsx" <<'__JOP_EOF__'
import { useTranslation } from 'react-i18next';

import { CurrencyText, IconCircle, ListRow, StatusBadge } from '@/components/ui';
import { formatPhone } from '@/lib/phone';
import { formatRelativeTime } from '@/lib/time';
import type { Contribution } from '@/types/domain';
import type { ReactNode } from 'react';

export type ContributionRowProps = {
  contribution: Contribution;
  showDivider?: boolean;
  /** Replaces the status badge, for example with an "Assign" button. */
  action?: ReactNode;
};

export function ContributionRow({
  contribution,
  showDivider,
  action,
}: ContributionRowProps) {
  const { t } = useTranslation();

  return (
    <ListRow
      showDivider={showDivider}
      leading={<IconCircle name="person-outline" size={40} />}
      title={contribution.contributorName}
      subtitle={`${formatPhone(contribution.contributorPhone)} · ${formatRelativeTime(
        contribution.createdAt,
        t,
      )}`}
      trailing={
        <>
          <CurrencyText
            type="smallBold"
            amountMinor={contribution.amountMinor}
            currency={contribution.currency}
          />
          {action ?? <StatusBadge status={contribution.status} size="sm" />}
        </>
      }
    />
  );
}
__JOP_EOF__

write_file "src/features/collections/member-picker-dialog.tsx"
cat > "src/features/collections/member-picker-dialog.tsx" <<'__JOP_EOF__'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, ListRow, StatusBadge } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatPhone } from '@/lib/phone';
import type { MemberCycleRow } from '@/types/domain';

export type MemberPickerDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  cancelLabel: string;
  members: MemberCycleRow[];
  onPick: (contributorId: string) => void;
  onCancel: () => void;
};

/** Pick one member. Members who already paid or have a payment pending are disabled. */
export function MemberPickerDialog({
  visible,
  title,
  message,
  cancelLabel,
  members,
  onPick,
  onCancel,
}: MemberPickerDialogProps) {
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable style={styles.overlay} onPress={onCancel} accessibilityLabel={cancelLabel}>
        <Pressable
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}
        >
          <ThemedText type="subtitle">{title}</ThemedText>
          <ThemedText themeColor="textSecondary">{message}</ThemedText>

          <ScrollView style={styles.list}>
            {members.map((row, index) => {
              const blocked = row.status === 'paid' || row.status === 'pending';
              return (
                <View key={row.contributor.id} style={blocked ? styles.blocked : undefined}>
                  <ListRow
                    showDivider={index < members.length - 1}
                    onPress={blocked ? undefined : () => onPick(row.contributor.id)}
                    accessibilityLabel={row.contributor.name}
                    title={row.contributor.name}
                    subtitle={formatPhone(row.contributor.phone)}
                    trailing={
                      <StatusBadge
                        status={row.status === 'paid' ? 'confirmed' : row.status}
                        size="sm"
                      />
                    }
                  />
                </View>
              );
            })}
          </ScrollView>

          <AppButton title={cancelLabel} variant="ghost" onPress={onCancel} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  list: {
    flexGrow: 0,
  },
  blocked: {
    opacity: 0.45,
  },
});
__JOP_EOF__

write_file "src/features/collections/care-fund-view.tsx"
cat > "src/features/collections/care-fund-view.tsx" <<'__JOP_EOF__'
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  ChoiceChips,
  CurrencyText,
  ProgressBar,
  SectionHeader,
  StatusBadge,
  TestBadge,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import type { CareFundDetail } from '@/types/domain';

import { ContributionRow } from './contribution-row';
import type { useCollection } from './use-collection';

type Controller = ReturnType<typeof useCollection>;

// Simulated contributors used by the test tools.
const SAMPLE_CONTRIBUTORS = [
  { name: 'Hana M.', phone: '0911000001' },
  { name: 'Dawit K.', phone: '0911000002' },
  { name: 'Meron A.', phone: '0911000003' },
  { name: 'Samuel B.', phone: '0911000004' },
];
const SAMPLE_AMOUNTS = [10000, 25000, 50000, 100000];
const MAX_LISTED = 20;

export type CareFundViewProps = {
  detail: CareFundDetail;
  ctrl: Controller;
};

export function CareFundView({ detail, ctrl }: CareFundViewProps) {
  const { t } = useTranslation();
  const { summary, contributions, canManage, collection } = detail;
  const [amount, setAmount] = useState<number>(25000);

  const sample = SAMPLE_CONTRIBUTORS[contributions.length % SAMPLE_CONTRIBUTORS.length]!;
  const pending = contributions.filter((c) => c.status === 'pending');
  const oldestPending = pending[pending.length - 1];

  function simulate(outcome: 'confirmed' | 'pending' | 'failed') {
    void ctrl.simulate({
      name: sample.name,
      phone: sample.phone,
      amountMinor: amount,
      outcome,
    });
  }

  return (
    <>
      <AppCard style={styles.progressCard}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('collections.careFund.confirmedSoFar')}
        </ThemedText>
        <CurrencyText type="amount" amountMinor={summary.confirmedMinor} />

        {summary.targetMinor !== null && summary.progressPercent !== null ? (
          <>
            <ProgressBar
              percent={summary.progressPercent}
              label={t('collections.careFund.percentOfGoal', {
                percent: summary.progressPercent,
              })}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {t('collections.careFund.percentOfGoal', {
                percent: summary.progressPercent,
              })}
              {' · '}
              {t('collections.careFund.goal', { target: formatMoney(summary.targetMinor) })}
            </ThemedText>
            {summary.reached ? (
              <StatusBadge status="confirmed" label={t('collections.careFund.goalReached')} />
            ) : (
              <ThemedText type="smallBold">
                {t('collections.careFund.remaining', {
                  amount: formatMoney(summary.remainingMinor ?? 0),
                })}
              </ThemedText>
            )}
          </>
        ) : null}

        <ThemedText type="small" themeColor="textSecondary">
          {t('collections.careFund.contributors', { count: summary.contributorCount })}
        </ThemedText>

        {/* Pending and failed money is always shown apart and never added in. */}
        {summary.pendingCount > 0 ? (
          <ThemedText type="small" themeColor="warningText">
            {t('collections.careFund.pendingNote', {
              amount: formatMoney(summary.pendingMinor),
              count: summary.pendingCount,
            })}
          </ThemedText>
        ) : null}
        {summary.failedCount > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.careFund.failedNote', { count: summary.failedCount })}
          </ThemedText>
        ) : null}
      </AppCard>

      <View style={styles.section}>
        <SectionHeader title={t('collections.careFund.contributions')} />
        {contributions.length === 0 ? (
          <ThemedText themeColor="textSecondary">
            {t('collections.careFund.noContributions')}
          </ThemedText>
        ) : (
          <AppCard padded={false}>
            {contributions.slice(0, MAX_LISTED).map((contribution, index, list) => (
              <ContributionRow
                key={contribution.id}
                contribution={contribution}
                showDivider={index < list.length - 1}
              />
            ))}
          </AppCard>
        )}
      </View>

      {canManage && collection.isTest ? (
        <AppCard style={styles.testCard}>
          <View style={styles.row}>
            <ThemedText type="smallBold">{t('collections.test.title')}</ThemedText>
            <TestBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.test.body')}
          </ThemedText>
          <ThemedText type="small">
            {t('collections.test.who')}: {sample.name}
          </ThemedText>
          <ChoiceChips
            label={t('collections.test.amount')}
            options={SAMPLE_AMOUNTS.map((value) => ({ value, label: formatMoney(value) }))}
            value={amount}
            onChange={setAmount}
          />
          <AppButton
            title={t('collections.test.simulatePaid')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() => simulate('confirmed')}
          />
          <AppButton
            title={t('collections.test.simulatePending')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() => simulate('pending')}
          />
          <AppButton
            title={t('collections.test.simulateFailed')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() => simulate('failed')}
          />
          {oldestPending ? (
            <>
              <AppButton
                title={t('collections.test.settlePending')}
                disabled={ctrl.busy}
                onPress={() => void ctrl.resolve(oldestPending.id, 'confirmed')}
              />
              <AppButton
                title={t('collections.test.failPending')}
                variant="danger"
                disabled={ctrl.busy}
                onPress={() => void ctrl.resolve(oldestPending.id, 'failed')}
              />
            </>
          ) : null}
        </AppCard>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  progressCard: {
    gap: Spacing.two,
  },
  section: {
    gap: Spacing.three,
  },
  testCard: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
__JOP_EOF__

write_file "src/features/collections/iqub-view.tsx"
cat > "src/features/collections/iqub-view.tsx" <<'__JOP_EOF__'
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppInput,
  ChoiceChips,
  ConfirmationDialog,
  CurrencyText,
  IconCircle,
  ListRow,
  ProgressBar,
  SectionHeader,
  StatusBadge,
  TestBadge,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { formatDate } from '@/lib/time';
import type {
  BadgeStatus,
} from '@/components/ui';
import type { Contribution, IqubDetail, MemberCycleStatus } from '@/types/domain';

import { ContributionRow } from './contribution-row';
import { MemberPickerDialog } from './member-picker-dialog';
import type { useCollection } from './use-collection';

type Controller = ReturnType<typeof useCollection>;

const UNKNOWN_PAYER = { name: 'Unknown payer', phone: '0922000099' };

function memberBadge(
  status: MemberCycleStatus,
  paidLabel: string,
): { status: BadgeStatus; label?: string } {
  return status === 'paid' ? { status: 'confirmed', label: paidLabel } : { status };
}

export type IqubViewProps = {
  detail: IqubDetail;
  ctrl: Controller;
};

export function IqubView({ detail, ctrl }: IqubViewProps) {
  const { t } = useTranslation();
  const { collection, cycle, members, cycles, unassigned, canManage } = detail;
  const perMember = collection.contributionMinor ?? 0;

  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [assigning, setAssigning] = useState<Contribution | null>(null);
  const [payoutCycle, setPayoutCycle] = useState<number | null>(null);
  const [testMemberId, setTestMemberId] = useState<string | null>(null);

  const paidLabel = t('collections.status.paid');
  const testMember =
    members.find((m) => m.contributor.id === testMemberId) ?? members[0] ?? null;

  async function handleAddMember() {
    const ok = await ctrl.addMember(memberName, memberPhone);
    if (ok) {
      setMemberName('');
      setMemberPhone('');
    }
  }

  async function handleAssign(contributorId: string) {
    const target = assigning;
    setAssigning(null);
    if (target) {
      await ctrl.assign(target.id, contributorId);
    }
  }

  async function handlePayout() {
    const target = payoutCycle;
    setPayoutCycle(null);
    if (target !== null) {
      await ctrl.recordPayout(target);
    }
  }

  const percent =
    cycle && cycle.expectedMinor > 0
      ? Math.min(100, Math.floor((cycle.collectedMinor * 100) / cycle.expectedMinor))
      : 0;

  const counts: { key: BadgeStatus; label?: string; value: number }[] = cycle
    ? [
        { key: 'confirmed', label: paidLabel, value: cycle.paidCount },
        { key: 'pending', value: cycle.pendingCount },
        { key: 'late', value: cycle.lateCount },
        { key: 'failed', value: cycle.failedCount },
        { key: 'due', value: cycle.dueCount },
      ]
    : [];

  return (
    <>
      {cycle ? (
        <AppCard style={styles.cycleCard}>
          <ThemedText type="subtitle">
            {t('collections.iqub.cycleTitle', {
              cycle: cycle.cycle,
              count: detail.cycleCount,
            })}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.iqub.due', { date: formatDate(cycle.dueDate) })}
            {cycle.recipientName
              ? ` · ${t('collections.iqub.potGoesTo', { name: cycle.recipientName })}`
              : ''}
          </ThemedText>

          <CurrencyText type="amount" amountMinor={cycle.collectedMinor} />
          <ProgressBar
            percent={percent}
            label={t('collections.iqub.collected', {
              collected: formatMoney(cycle.collectedMinor),
              expected: formatMoney(cycle.expectedMinor),
            })}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.iqub.collected', {
              collected: formatMoney(cycle.collectedMinor),
              expected: formatMoney(cycle.expectedMinor),
            })}
          </ThemedText>

          <View style={styles.badges}>
            {counts
              .filter((entry) => entry.value > 0)
              .map((entry) => (
                <StatusBadge
                  key={entry.key}
                  status={entry.key}
                  label={`${entry.label ?? t(`status.${entry.key}`)}: ${entry.value}`}
                  size="sm"
                />
              ))}
          </View>
        </AppCard>
      ) : (
        <AppCard style={styles.cycleCard}>
          <ThemedText type="subtitle">{t('collections.iqub.noMembersTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">
            {t('collections.iqub.noMembersBody', { amount: formatMoney(perMember) })}
          </ThemedText>
        </AppCard>
      )}

      {ctrl.errorCode ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {t(`collections.errors.${ctrl.errorCode}`, {
            defaultValue: t('collections.errors.failed'),
          })}
        </ThemedText>
      ) : null}

      {members.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={t('collections.iqub.members')} />
          <AppCard padded={false}>
            {members.map((row, index) => {
              const badge = memberBadge(row.status, paidLabel);
              return (
                <ListRow
                  key={row.contributor.id}
                  showDivider={index < members.length - 1}
                  leading={<IconCircle name="person-outline" size={40} />}
                  title={row.contributor.name}
                  subtitle={formatPhone(row.contributor.phone)}
                  trailing={<StatusBadge status={badge.status} label={badge.label} size="sm" />}
                />
              );
            })}
          </AppCard>
        </View>
      ) : null}

      {canManage ? (
        <View style={styles.section}>
          <SectionHeader title={t('collections.iqub.addMember')} />
          <AppCard style={styles.form}>
            <AppInput
              label={t('collections.iqub.memberName')}
              value={memberName}
              onChangeText={setMemberName}
            />
            <AppInput
              label={t('collections.iqub.memberPhone')}
              placeholder="09XXXXXXXX"
              keyboardType="phone-pad"
              value={memberPhone}
              onChangeText={setMemberPhone}
              helperText={t('collections.iqub.memberPhoneHint')}
            />
            <AppButton
              title={t('collections.iqub.add')}
              loading={ctrl.busy}
              disabled={memberName.trim() === '' || memberPhone.trim() === ''}
              onPress={handleAddMember}
            />
          </AppCard>
        </View>
      ) : null}

      {unassigned.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={t('collections.iqub.unassigned')} />
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.iqub.unassignedBody')}
          </ThemedText>
          <AppCard padded={false}>
            {unassigned.map((contribution, index) => (
              <ContributionRow
                key={contribution.id}
                contribution={contribution}
                showDivider={index < unassigned.length - 1}
                action={
                  canManage && members.length > 0 ? (
                    <AppButton
                      title={t('collections.iqub.assign')}
                      variant="secondary"
                      fullWidth={false}
                      disabled={ctrl.busy}
                      onPress={() => setAssigning(contribution)}
                    />
                  ) : undefined
                }
              />
            ))}
          </AppCard>
        </View>
      ) : null}

      {cycles.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={t('collections.iqub.cycles')} />
          <AppCard padded={false}>
            {cycles.map((entry, index) => (
              <ListRow
                key={entry.cycle}
                showDivider={index < cycles.length - 1}
                title={t('collections.iqub.cycleRow', { cycle: entry.cycle })}
                subtitle={`${formatDate(entry.dueDate)} · ${t('collections.iqub.paidOf', {
                  paid: entry.paidCount,
                  total: entry.memberCount,
                })}`}
                trailing={
                  <>
                    <CurrencyText
                      type="smallBold"
                      amountMinor={entry.collectedMinor}
                    />
                    {entry.payoutRecordedAt ? (
                      <ThemedText type="small" themeColor="successText">
                        {t('collections.iqub.payoutRecorded')}
                      </ThemedText>
                    ) : canManage ? (
                      <AppButton
                        title={t('collections.iqub.recordPayout')}
                        variant="secondary"
                        fullWidth={false}
                        disabled={ctrl.busy}
                        onPress={() => setPayoutCycle(entry.cycle)}
                      />
                    ) : null}
                  </>
                }
              />
            ))}
          </AppCard>
        </View>
      ) : null}

      {canManage && collection.isTest && members.length > 0 && testMember ? (
        <AppCard style={styles.form}>
          <View style={styles.row}>
            <ThemedText type="smallBold">{t('collections.test.title')}</ThemedText>
            <TestBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.test.body')}
          </ThemedText>
          <ChoiceChips
            label={t('collections.test.who')}
            options={members.map((m) => ({ value: m.contributor.id, label: m.contributor.name }))}
            value={testMember.contributor.id}
            onChange={setTestMemberId}
          />
          <AppButton
            title={t('collections.test.simulatePaid')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() =>
              void ctrl.simulate({ contributorId: testMember.contributor.id, outcome: 'confirmed' })
            }
          />
          <AppButton
            title={t('collections.test.simulatePending')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() =>
              void ctrl.simulate({ contributorId: testMember.contributor.id, outcome: 'pending' })
            }
          />
          <AppButton
            title={t('collections.test.simulateFailed')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() =>
              void ctrl.simulate({ contributorId: testMember.contributor.id, outcome: 'failed' })
            }
          />
          {testMember.pendingContributionId ? (
            <>
              <AppButton
                title={t('collections.test.settlePending')}
                disabled={ctrl.busy}
                onPress={() =>
                  void ctrl.resolve(testMember.pendingContributionId as string, 'confirmed')
                }
              />
              <AppButton
                title={t('collections.test.failPending')}
                variant="danger"
                disabled={ctrl.busy}
                onPress={() =>
                  void ctrl.resolve(testMember.pendingContributionId as string, 'failed')
                }
              />
            </>
          ) : null}
          <AppButton
            title={t('collections.test.unknownPayer')}
            variant="ghost"
            disabled={ctrl.busy}
            onPress={() =>
              void ctrl.simulate({
                name: UNKNOWN_PAYER.name,
                phone: UNKNOWN_PAYER.phone,
                outcome: 'confirmed',
              })
            }
          />
        </AppCard>
      ) : null}

      <MemberPickerDialog
        visible={assigning !== null}
        title={t('collections.iqub.assignTitle')}
        message={t('collections.iqub.assignBody')}
        cancelLabel={t('common.cancel')}
        members={members}
        onPick={handleAssign}
        onCancel={() => setAssigning(null)}
      />

      <ConfirmationDialog
        visible={payoutCycle !== null}
        title={t('collections.iqub.payoutTitle', { cycle: payoutCycle ?? 0 })}
        message={t('collections.iqub.payoutBody')}
        confirmLabel={t('collections.iqub.payoutConfirm')}
        cancelLabel={t('common.cancel')}
        loading={ctrl.busy}
        onConfirm={handlePayout}
        onCancel={() => setPayoutCycle(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  cycleCard: {
    gap: Spacing.two,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  section: {
    gap: Spacing.three,
  },
  form: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
__JOP_EOF__

write_file "src/features/collections/collection-detail-screen.tsx"
cat > "src/features/collections/collection-detail-screen.tsx" <<'__JOP_EOF__'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import {
  AppHeader,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';

import { CareFundView } from './care-fund-view';
import { IqubView } from './iqub-view';
import { ShareCard } from './share-card';
import { useCollection } from './use-collection';

export default function CollectionDetailScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ctrl = useCollection(id);
  const { state } = ctrl;

  const header = (title: string) => (
    <AppHeader
      title={title}
      onBack={() => router.back()}
      backLabel={t('common.back')}
    />
  );

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header(t('collections.title'))}
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header(t('collections.title'))}
        <ErrorState
          title={t('home.errorTitle')}
          description={t(`collections.errors.${state.code}`, {
            defaultValue: t('collections.loadError'),
          })}
          retryLabel={t('common.retry')}
          onRetry={ctrl.reload}
        />
      </ScreenContainer>
    );
  }

  const { detail } = state;

  return (
    <ScreenContainer
      hasTabBar={false}
      refreshing={ctrl.refreshing}
      onRefresh={ctrl.refresh}
    >
      {header(detail.collection.name)}

      <TestBanner />

      {detail.collection.description ? (
        <ThemedText themeColor="textSecondary">{detail.collection.description}</ThemedText>
      ) : null}

      {detail.kind === 'care_fund' ? (
        <>
          {ctrl.errorCode ? (
            <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
              {t(`collections.errors.${ctrl.errorCode}`, {
                defaultValue: t('collections.errors.failed'),
              })}
            </ThemedText>
          ) : null}
          <CareFundView detail={detail} ctrl={ctrl} />
        </>
      ) : (
        <IqubView detail={detail} ctrl={ctrl} />
      )}

      <ShareCard collection={detail.collection} />
    </ScreenContainer>
  );
}
__JOP_EOF__

write_file "src/app/collections/index.tsx"
cat > "src/app/collections/index.tsx" <<'__JOP_EOF__'
import CollectionsScreen from '@/features/collections/collections-screen';

export default CollectionsScreen;
__JOP_EOF__

write_file "src/app/collections/new.tsx"
cat > "src/app/collections/new.tsx" <<'__JOP_EOF__'
import NewCollectionScreen from '@/features/collections/new-collection-screen';

export default NewCollectionScreen;
__JOP_EOF__

write_file "src/app/collections/[id].tsx"
cat > "src/app/collections/[id].tsx" <<'__JOP_EOF__'
import CollectionDetailScreen from '@/features/collections/collection-detail-screen';

export default CollectionDetailScreen;
__JOP_EOF__

echo
echo "Done. A backup of your previous src/ is in .jop-backup-a2-collections/"
echo
echo "No new packages are needed. Next:"
echo "  1) npx expo start --clear --tunnel ngrok"
echo "  2) In a second terminal: cd ~/jimma-open-pay/apps/mobile && npx tsc --noEmit"
