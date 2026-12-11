#!/usr/bin/env bash
# Jimma Open Pay, A2 part 3: Auth and onboarding (register, verify, login, reset, onboarding, log out).
# Run from ~/jimma-open-pay/apps/mobile :   bash apply-a2-auth.sh
# Your whole src/ folder is copied to .jop-backup-a2-auth/ before anything changes.
set -euo pipefail

if [ ! -f package.json ] || [ ! -f "src/features/team/team-screen.tsx" ]; then
  echo "Run this from apps/mobile, after the Profile step (apply-a2-profile.sh) has been applied." >&2
  exit 1
fi

if [ -d ".jop-backup-a2-auth" ]; then
  echo "Backup folder .jop-backup-a2-auth already exists. Remove or rename it, then run again." >&2
  exit 1
fi

mkdir -p .jop-backup-a2-auth
cp -r src .jop-backup-a2-auth/src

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
  /** Normalized Ethiopian number, +251XXXXXXXXX. */
  phone: string;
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

// ---------- Session, permissions and team ----------

/** What the signed-in person may do in the active workspace. The server enforces it too. */
export type Capabilities = {
  viewCollections: boolean;
  manageCollections: boolean;
  manageProviders: boolean;
  manageQr: boolean;
  createRequests: boolean;
  viewTeam: boolean;
  manageTeam: boolean;
};

export type SessionInfo = {
  user: UserProfile;
  workspaces: Workspace[];
  /** Null for a brand-new account that has not created a workspace yet. */
  activeWorkspaceId: string | null;
  capabilities: Capabilities;
};

export type TeamMemberStatus = 'active' | 'invited';

export type TeamMember = {
  id: string;
  name: string;
  phone: string;
  role: WorkspaceRole;
  status: TeamMemberStatus;
  isYou: boolean;
};

export type TeamOverview = {
  members: TeamMember[];
  myRole: WorkspaceRole;
  canManage: boolean;
  /** Roles the signed-in person is allowed to give to others. */
  assignableRoles: WorkspaceRole[];
};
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
  profile: {
    title: 'Profile',
    workspace: 'Workspace',
    switchWorkspace: 'Switch workspace',
    team: 'Team and roles',
    teamManage: 'Invite people and manage their roles',
    teamView: 'See who is in this workspace',
    preferences: 'Preferences',
    language: 'Language',
    theme: 'Theme',
    themeOptions: {
      system: 'Same as phone',
      light: 'Light',
      dark: 'Dark',
    },
    notifications: 'Notifications',
    notify: {
      paymentConfirmed: 'Payment confirmed',
      needsAttention: 'Needs attention (pending or failed)',
      dailySummary: 'Daily summary',
    },
    notifyNote:
      'Push notifications arrive with the backend. These choices are saved on this phone.',
    security: 'Security',
    changePassword: 'Change password',
    activeSessions: 'Active sessions',
    about: 'About',
    version: 'Version',
    dataMode: 'Data',
    dataModeValue: 'Simulated',
    aboutBody:
      'Jimma Open Pay helps you receive and track payments from different providers in one place. It does not hold your money.',
  },
  roles: {
    owner: 'Owner',
    admin: 'Admin',
    cashier: 'Cashier',
    collector: 'Collector',
    viewer: 'Viewer',
  },
  workspaces: {
    title: 'Workspaces',
    hint: 'Choose the business or account you are working in. Each one has its own data and your own role.',
    switchError: 'We could not switch workspace. Please try again.',
    kind: {
      business: 'Business',
      personal: 'Personal',
    },
  },
  team: {
    title: 'Team and roles',
    yourRole: 'Your role here',
    readOnly: 'Only owners and admins can manage the team.',
    members: 'Members',
    you: 'you',
    invited: 'Invited',
    tapToEdit: 'Tap a member to change their role or remove them.',
    invite: 'Invite a member',
    name: 'Full name',
    phone: 'Phone number',
    role: 'Role',
    roleHint: {
      owner: 'Full control of the workspace.',
      admin: 'Manages payment methods, the QR, requests, collections and team members, but not other admins.',
      cashier: 'Creates and cancels payment requests. Cannot change settings or see collections.',
      collector: 'Manages Care Funds and Iqubs.',
      viewer: 'Can look at collections. Cannot change anything.',
    },
    send: 'Send invitation',
    changeRoleTitle: 'Change role for {{name}}',
    removeMember: 'Remove from workspace',
    removeConfirmTitle: 'Remove {{name}}?',
    removeConfirmBody: 'They will lose access to this workspace right away.',
    errors: {
      invalid_name: 'Enter a name between 2 and 60 characters.',
      invalid_phone: 'Enter a valid Ethiopian mobile number, for example 0912345678.',
      duplicate_member: 'This phone number is already in the team.',
      too_many_members: 'This workspace has reached the team limit.',
      invalid_role: 'That role cannot be given.',
      forbidden: 'You do not have permission to do this.',
      self: 'You cannot change or remove yourself.',
      not_found: 'This person could not be found.',
      failed: 'That did not work. Please try again.',
    },
  },
  auth: {
    tagline: 'One place to receive, track and verify payments.',
    createAccount: 'Create account',
    login: 'Log in',
    loginTitle: 'Welcome back',
    loginSubtitle: 'Log in with your phone number and password.',
    registerTitle: 'Create your account',
    registerSubtitle: 'We will text you a code to confirm your phone number.',
    noAccount: 'New here?',
    haveAccount: 'Already have an account?',
    forgot: 'Forgot password?',
    fullName: 'Full name',
    phone: 'Phone number',
    phoneHint: 'Example: 0912345678',
    password: 'Password',
    confirmPassword: 'Confirm password',
    currentPassword: 'Current password',
    newPassword: 'New password',
    passwordRules: 'At least 8 characters, with a letter and a number.',
    code: 'Verification code',
    verifyTitle: 'Confirm your phone',
    verifySubtitle: 'Enter the 6-digit code sent to {{phone}}. It expires in 5 minutes.',
    verify: 'Confirm',
    resend: 'Resend code',
    resendIn: 'Resend in {{time}}',
    testCodeTitle: 'Test mode: no real SMS is sent',
    testCodeBody: 'Your code is {{code}}.',
    forgotTitle: 'Reset your password',
    forgotSubtitle: 'Enter your phone number and we will send you a code.',
    sendCode: 'Send code',
    resetTitle: 'Choose a new password',
    resetSubtitle: 'Enter the code sent to {{phone}} and your new password.',
    resetSubmit: 'Change password',
    resetDone: 'Your password was changed. Log in with the new one.',
    demoTitle: 'Demo account',
    demoBody: 'Phone {{phone}}, password {{password}}.',
    demoFill: 'Fill in the demo account',
    onboarding: {
      title: 'Welcome, {{name}}',
      subtitle: 'Set up where your payments will be tracked. You can add more later.',
      business: 'Business',
      businessBody: 'A shop, cafeteria, group or organization that receives payments.',
      personal: 'Personal',
      personalBody: 'Your own account for paying and tracking.',
      businessName: 'Business name',
      businessNamePlaceholder: 'For example: Abebe Cafeteria',
      continue: 'Continue',
    },
    logout: {
      button: 'Log out',
      confirmTitle: 'Log out?',
      confirmBody: 'You will need your phone number and password to log in again.',
      confirm: 'Log out',
    },
    changePassword: {
      title: 'Change password',
      submit: 'Change password',
      hint: 'Other devices where you are logged in will be logged out.',
      done: 'Your password was changed.',
    },
    passwordProblem: {
      too_short: 'Use at least 8 characters.',
      too_long: 'Use at most 72 characters.',
      needs_letter: 'Include at least one letter.',
      needs_digit: 'Include at least one number.',
    },
    errors: {
      invalid_phone: 'Enter a valid Ethiopian mobile number, for example 0912345678.',
      invalid_name: 'Enter a name between 2 and 60 characters.',
      weak_password: 'Use at least 8 characters, with a letter and a number.',
      password_mismatch: 'The two passwords do not match.',
      phone_taken: 'An account with this phone number already exists. Log in instead.',
      invalid_credentials: 'Phone number or password is not correct.',
      not_verified: 'Please confirm your phone number first.',
      invalid_code: 'That code is not correct.',
      code_expired: 'That code has expired. Ask for a new one.',
      code_locked: 'Too many wrong codes. Ask for a new code.',
      too_many_attempts: 'Too many attempts. Try again in {{seconds}} seconds.',
      resend_wait: 'Please wait {{seconds}} seconds before asking for another code.',
      invalid_token: 'Your session has expired. Please log in again.',
      wrong_password: 'Your current password is not correct.',
      not_found: 'We could not find that. Please start again.',
      unauthenticated: 'Please log in again.',
      invalid_kind: 'Choose business or personal.',
      too_many_workspaces: 'You have reached the workspace limit.',
      no_workspace: 'Create a workspace first.',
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
  profile: {
    title: 'Piroofaayilii',
    workspace: 'Iddoo hojii',
    switchWorkspace: 'Iddoo hojii jijjiiri',
    team: 'Gareefi gahee',
    teamManage: 'Namoota affeeruufi gahee isaanii to’achuuf',
    teamView: 'Eenyuun iddoo hojii kana keessa akka jiru ilaali',
    preferences: 'Filannoowwan',
    language: 'Afaan',
    theme: 'Mara’a bifaa',
    themeOptions: {
      system: 'Akka bilbilaa',
      light: 'Ifaa',
      dark: 'Dukkana',
    },
    notifications: 'Beeksisoota',
    notify: {
      paymentConfirmed: 'Kaffaltiin mirkanaa’e',
      needsAttention: 'Xiyyeeffannoo barbaada (eegaa jira yookaan hin milkoofne)',
      dailySummary: 'Cuunfaa guyyaa',
    },
    notifyNote:
      'Beeksisoonni dhiibbaa (push) backend wajjin dhufu. Filannoon kun bilbila kana irratti ni olkaa’ama.',
    security: 'Nageenya',
    changePassword: 'Jecha icciitii jijjiiri',
    activeSessions: 'Seensa hojii irra jiran',
    about: 'Waa’ee',
    version: 'Gosa',
    dataMode: 'Daataa',
    dataModeValue: 'Fakkeenyaa',
    aboutBody:
      'Jimma Open Pay kaffaltiiwwan dhiyeessitoota garaagaraa irraa iddoo tokkotti fudhachuufi hordofuuf si gargaara. Maallaqa kee hin qabu.',
  },
  roles: {
    owner: 'Abbaa qabeenyaa',
    admin: 'Bulchaa',
    cashier: 'Kaffaltii fudhataa',
    collector: 'Funaanaa',
    viewer: 'Ilaalaa',
  },
  workspaces: {
    title: 'Iddoowwan hojii',
    hint: 'Daldala yookaan akaawuntii ati keessa hojjetu filadhu. Tokkoon tokkoon isaanii daataa ofii fi gahee kee mataa isaa qaba.',
    switchError: 'Iddoo hojii jijjiiruu hin dandeenye. Maaloo irra deebi’ii yaali.',
    kind: {
      business: 'Daldala',
      personal: 'Dhuunfaa',
    },
  },
  team: {
    title: 'Gareefi gahee',
    yourRole: 'Gahee kee as keessatti',
    readOnly: 'Abbaan qabeenyaa fi bulchiinsa qofti garee to’achuu danda’a.',
    members: 'Miseensota',
    you: 'ati',
    invited: 'Affeeramee',
    tapToEdit: 'Gahee miseensaa jijjiiruuf yookaan baasuuf miseensa tuqi.',
    invite: 'Miseensa affeeri',
    name: 'Maqaa guutuu',
    phone: 'Lakkoofsa bilbilaa',
    role: 'Gahee',
    roleHint: {
      owner: 'Iddoo hojii guutummaatti to’ata.',
      admin: 'Mala kaffaltii, QR, gaaffii, funaannoo fi miseensota garee to’ata; bulchitoota biroo hin to’annu.',
      cashier: 'Gaaffii kaffaltii uumuu fi haquu danda’a. Qindaa’ina jijjiiruu yookaan funaannoo ilaaluu hin danda’u.',
      collector: 'Gumaacha Gargaarsaa fi Iqubii to’ata.',
      viewer: 'Funaannoo ilaaluu danda’a. Homaa jijjiiruu hin danda’u.',
    },
    send: 'Affeerraa ergi',
    changeRoleTitle: 'Gahee {{name}} jijjiiri',
    removeMember: 'Iddoo hojii keessaa baasi',
    removeConfirmTitle: '{{name}} baasuu?',
    removeConfirmBody: 'Battalumatti iddoo hojii kanaan ala ta’u.',
    errors: {
      invalid_name: 'Maqaa arfii 2 hanga 60 gidduu galchi.',
      invalid_phone: 'Lakkoofsa bilbilaa Itiyoophiyaa sirrii galchi, fakkeenyaaf 0912345678.',
      duplicate_member: 'Lakkoofsi bilbilaa kun duraanuu garee keessa jira.',
      too_many_members: 'Iddoon hojii kun daangaa gareetii gaheera.',
      invalid_role: 'Gaheen sun kennamuu hin danda’u.',
      forbidden: 'Hojii kana raawwachuuf hayyama hin qabdu.',
      self: 'Ofii kee jijjiiruu yookaan baasuu hin dandeessu.',
      not_found: 'Nama kana argachuu hin dandeenye.',
      failed: 'Kun hin milkoofne. Maaloo irra deebi’ii yaali.',
    },
  },
  auth: {
    tagline: 'Iddoo tokkotti kaffaltii fudhadhu, hordofi fi mirkaneessi.',
    createAccount: 'Akaawuntii uumi',
    login: 'Seeni',
    loginTitle: 'Baga nagaan dhufte',
    loginSubtitle: 'Lakkoofsa bilbilaa fi jecha icciitii kee fayyadamuun seeni.',
    registerTitle: 'Akaawuntii kee uumi',
    registerSubtitle: 'Lakkoofsa bilbilaa kee mirkaneessuuf koodii ergina.',
    noAccount: 'Haaraa dhaa?',
    haveAccount: 'Akaawuntii qabdaa?',
    forgot: 'Jecha icciitii irraanfatte?',
    fullName: 'Maqaa guutuu',
    phone: 'Lakkoofsa bilbilaa',
    phoneHint: 'Fakkeenya: 0912345678',
    password: 'Jecha icciitii',
    confirmPassword: 'Jecha icciitii mirkaneessi',
    currentPassword: 'Jecha icciitii ammaa',
    newPassword: 'Jecha icciitii haaraa',
    passwordRules: 'Qubee 8 ol, qubee tokkoo fi lakkoofsa tokko of keessaa qabu.',
    code: 'Koodii mirkaneessaa',
    verifyTitle: 'Bilbila kee mirkaneessi',
    verifySubtitle: 'Koodii lakkoofsa 6 gara {{phone}} ergame galchi. Daqiiqaa 5 keessatti xumurama.',
    verify: 'Mirkaneessi',
    resend: 'Koodii deebisii ergi',
    resendIn: 'Deebisii erguu {{time}} booda',
    testCodeTitle: 'Haala qorannoo: ergaan SMS dhugaa hin ergamu',
    testCodeBody: 'Koodiin kee {{code}} dha.',
    forgotTitle: 'Jecha icciitii haaromsi',
    forgotSubtitle: 'Lakkoofsa bilbilaa kee galchi; koodii sitti ergina.',
    sendCode: 'Koodii ergi',
    resetTitle: 'Jecha icciitii haaraa filadhu',
    resetSubtitle: 'Koodii gara {{phone}} ergame fi jecha icciitii haaraa galchi.',
    resetSubmit: 'Jecha icciitii jijjiiri',
    resetDone: 'Jechi icciitii kee jijjiirameera. Kan haaraa fayyadamuun seeni.',
    demoTitle: 'Akaawuntii fakkeenyaa',
    demoBody: 'Bilbila {{phone}}, jecha icciitii {{password}}.',
    demoFill: 'Akaawuntii fakkeenyaa guuti',
    onboarding: {
      title: 'Baga nagaan dhufte, {{name}}',
      subtitle: 'Iddoo kaffaltiin kee itti hordofamu qopheessi. Booda dabaluu dandeessa.',
      business: 'Daldala',
      businessBody: 'Suuqii, kafeeteeriyaa, garee yookaan dhaabbata kaffaltii fudhatu.',
      personal: 'Dhuunfaa',
      personalBody: 'Akaawuntii kee mataa kee kaffaluu fi hordofuuf.',
      businessName: 'Maqaa daldalaa',
      businessNamePlaceholder: 'Fakkeenyaaf: Kafeeteeriyaa Abebe',
      continue: 'Itti fufi',
    },
    logout: {
      button: 'Ba’i',
      confirmTitle: 'Ba’uu?',
      confirmBody: 'Deebitee seenuuf lakkoofsa bilbilaa fi jecha icciitii kee barbaachisa.',
      confirm: 'Ba’i',
    },
    changePassword: {
      title: 'Jecha icciitii jijjiiri',
      submit: 'Jecha icciitii jijjiiri',
      hint: 'Meeshaalee biroo irratti seentee jirtu ni baatu.',
      done: 'Jechi icciitii kee jijjiirameera.',
    },
    passwordProblem: {
      too_short: 'Qubee 8 ol fayyadami.',
      too_long: 'Qubee 72 gad fayyadami.',
      needs_letter: 'Qubee tokko dabali.',
      needs_digit: 'Lakkoofsa tokko dabali.',
    },
    errors: {
      invalid_phone: 'Lakkoofsa bilbilaa Itiyoophiyaa sirrii galchi, fakkeenyaaf 0912345678.',
      invalid_name: 'Maqaa arfii 2 hanga 60 gidduu galchi.',
      weak_password: 'Qubee 8 ol, qubee tokkoo fi lakkoofsa tokko fayyadami.',
      password_mismatch: 'Jechoonni icciitii lamaan wal hin simatan.',
      phone_taken: 'Akaawuntiin lakkoofsa bilbilaa kanaan duraanuu jira. Seeni.',
      invalid_credentials: 'Lakkoofsi bilbilaa yookaan jechi icciitii sirrii miti.',
      not_verified: 'Dura lakkoofsa bilbilaa kee mirkaneessi.',
      invalid_code: 'Koodiin sun sirrii miti.',
      code_expired: 'Koodiin sun yeroon isaa darbeera. Haaraa gaafadhu.',
      code_locked: 'Koodiin dogoggoraa baayyee ta’eera. Koodii haaraa gaafadhu.',
      too_many_attempts: 'Yaaliin baayyee ta’eera. Sekondii {{seconds}} booda deebi’ii yaali.',
      resend_wait: 'Koodii biraa gaafachuu dura sekondii {{seconds}} eegi.',
      invalid_token: 'Yeroon seensa kee darbeera. Maaloo deebitee seeni.',
      wrong_password: 'Jechi icciitii ammaa kee sirrii miti.',
      not_found: 'Wanti sun hin argamne. Maaloo irra deebi’ii jalqabi.',
      unauthenticated: 'Maaloo deebitee seeni.',
      invalid_kind: 'Daldala yookaan dhuunfaa filadhu.',
      too_many_workspaces: 'Daangaa iddoo hojii gaheerta.',
      no_workspace: 'Dura iddoo hojii uumi.',
      failed: 'Kun hin milkoofne. Maaloo irra deebi’ii yaali.',
    },
  },
  direction: {
    received: 'Fudhatame',
    paid: 'Kaffalame',
  },
};
__JOP_EOF__

write_file "src/lib/password.ts"
cat > "src/lib/password.ts" <<'__JOP_EOF__'
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72;

export type PasswordProblem =
  | 'too_short'
  | 'too_long'
  | 'needs_letter'
  | 'needs_digit';

/**
 * At least 8 characters with a letter and a number. The same rule runs on the
 * phone (for quick feedback) and on the server (the one that counts).
 */
export function checkPassword(password: string): PasswordProblem | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return 'too_short';
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return 'too_long';
  }
  if (!/[A-Za-z]/.test(password)) {
    return 'needs_letter';
  }
  if (!/\d/.test(password)) {
    return 'needs_digit';
  }
  return null;
}
__JOP_EOF__

write_file "src/lib/permissions.ts"
cat > "src/lib/permissions.ts" <<'__JOP_EOF__'
import type { Capabilities, WorkspaceRole } from '@/types/domain';

/** Used before a person has any workspace. */
export const NO_CAPABILITIES: Capabilities = {
  viewCollections: false,
  manageCollections: false,
  manageProviders: false,
  manageQr: false,
  createRequests: false,
  viewTeam: false,
  manageTeam: false,
};

export const ALL_ROLES: WorkspaceRole[] = [
  'owner',
  'admin',
  'cashier',
  'collector',
  'viewer',
];

/**
 * What each role may do. The app uses this to hide buttons it cannot use;
 * the server repeats every check and is the real gatekeeper.
 */
export function capabilitiesFor(role: WorkspaceRole): Capabilities {
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin';
  return {
    viewCollections: ['owner', 'admin', 'collector', 'viewer'].includes(role),
    manageCollections: ['owner', 'admin', 'collector'].includes(role),
    manageProviders: isOwner || isAdmin,
    manageQr: isOwner || isAdmin,
    createRequests: ['owner', 'admin', 'cashier'].includes(role),
    viewTeam: true,
    manageTeam: isOwner || isAdmin,
  };
}

const ASSIGNABLE_BY: Record<WorkspaceRole, WorkspaceRole[]> = {
  owner: ['admin', 'cashier', 'collector', 'viewer'],
  admin: ['cashier', 'collector', 'viewer'],
  cashier: [],
  collector: [],
  viewer: [],
};

/** Roles the actor may give to someone else. Nobody can hand out "owner". */
export function assignableRoles(actor: WorkspaceRole): WorkspaceRole[] {
  return ASSIGNABLE_BY[actor];
}

/** Whether the actor may change or remove someone who currently has this role. */
export function canModifyMember(
  actor: WorkspaceRole,
  target: WorkspaceRole,
): boolean {
  return ASSIGNABLE_BY[actor].includes(target);
}
__JOP_EOF__

write_file "src/services/errors.ts"
cat > "src/services/errors.ts" <<'__JOP_EOF__'
/**
 * An error the server reports on purpose. `message` is the error code, for
 * example "invalid_credentials". Some errors say how long to wait.
 */
export class ServiceError extends Error {
  readonly retryAfterSeconds?: number;

  constructor(code: string, retryAfterSeconds?: number) {
    super(code);
    this.name = 'ServiceError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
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
  SessionInfo,
  StaticQr,
  TeamMember,
  TeamOverview,
  Transaction,
  TransactionDetail,
  UserProfile,
  Workspace,
  WorkspaceKind,
  WorkspaceRole,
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

export type OtpPurpose = 'register' | 'reset';

export type OtpChallenge = {
  expiresAt: string;
  /** Resending is blocked until this time. */
  resendAvailableAt: string;
  /** Test mode only. No real SMS is sent, so the code is shown on screen. */
  testCode?: string;
};

export type AuthSession = {
  /** Kept in secure storage. It is replaced every time the app restores a session. */
  refreshToken: string;
};

export interface AuthService {
  register(input: {
    fullName: string;
    phone: string;
    password: string;
  }): Promise<OtpChallenge & { phone: string }>;
  verifyRegistration(input: { phone: string; code: string }): Promise<AuthSession>;
  resendOtp(input: { phone: string; purpose: OtpPurpose }): Promise<OtpChallenge>;
  signIn(input: { phone: string; password: string }): Promise<AuthSession>;
  requestPasswordReset(input: {
    phone: string;
  }): Promise<OtpChallenge & { phone: string }>;
  resetPassword(input: {
    phone: string;
    code: string;
    newPassword: string;
  }): Promise<void>;
  /** Signs the other devices out and returns a fresh token for this one. */
  changePassword(input: {
    currentPassword: string;
    newPassword: string;
  }): Promise<AuthSession>;
  restore(refreshToken: string): Promise<AuthSession>;
  signOut(refreshToken: string | null): Promise<void>;
}

export interface SessionService {
  getSession(): Promise<SessionInfo>;
  /** Creates the person's first (or another) workspace and makes it active. */
  createWorkspace(input: {
    name: string;
    kind: WorkspaceKind;
  }): Promise<SessionInfo>;
  /** Switches the active workspace. Everything else then reads that workspace's data. */
  switchWorkspace(workspaceId: string): Promise<SessionInfo>;
}

export interface TeamService {
  list(): Promise<TeamOverview>;
  invite(input: {
    name: string;
    phone: string;
    role: WorkspaceRole;
  }): Promise<TeamMember>;
  changeRole(memberId: string, role: WorkspaceRole): Promise<void>;
  remove(memberId: string): Promise<void>;
}

export interface AppServices {
  auth: AuthService;
  session: SessionService;
  team: TeamService;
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
import { mockAuthService } from './mock/auth-service';
import { mockCollectionsService } from './mock/collections-service';
import { mockHomeService } from './mock/home-service';
import { mockPayService } from './mock/pay-service';
import { mockProvidersService } from './mock/providers-service';
import { mockReceiveService } from './mock/receive-service';
import { mockSessionService } from './mock/session-service';
import { mockTeamService } from './mock/team-service';
import { mockTestTools } from './mock/test-tools';
import type { AppServices } from './types';

/**
 * The one place that decides where data comes from.
 * When the backend is ready, import the API implementations here instead
 * (for example from ./api) and no screen has to change.
 */
export const services: AppServices = {
  auth: mockAuthService,
  session: mockSessionService,
  team: mockTeamService,
  home: mockHomeService,
  activity: mockActivityService,
  providers: mockProvidersService,
  receive: mockReceiveService,
  collections: mockCollectionsService,
  pay: mockPayService,
  testTools: mockTestTools,
};
__JOP_EOF__

write_file "src/services/mock/crypto.ts"
cat > "src/services/mock/crypto.ts" <<'__JOP_EOF__'
/**
 * MOCK ONLY. A small non-cryptographic hash so the mock server never keeps a
 * password as plain text. The real server uses Argon2id or bcrypt.
 */
export function mockHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function hashPassword(password: string, salt: string): string {
  return `${salt}$${mockHash(`${salt}:${password}`)}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const salt = stored.split('$')[0] ?? '';
  return hashPassword(password, salt) === stored;
}
__JOP_EOF__

write_file "src/services/mock/data.ts"
cat > "src/services/mock/data.ts" <<'__JOP_EOF__'
import type {
  PaymentStatus,
  ProviderConnection,
  Transaction,
} from '@/types/domain';

// Everything in this file is simulated. It is never real money.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// The signed-in person comes from the account registry in ./workspaces.

// The workspace is workspace-aware now; it lives in ./workspaces.
export { mockWorkspace } from './workspaces';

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
__JOP_EOF__

write_file "src/services/mock/workspaces.ts"
cat > "src/services/mock/workspaces.ts" <<'__JOP_EOF__'
import type { TeamMember, UserProfile, Workspace } from '@/types/domain';

import { hashPassword } from './crypto';

/**
 * The mock server keeps a list of accounts. Each account has its own
 * workspaces, and each workspace has its own data and the person's role in it.
 */
export const MAIN_WORKSPACE_ID = 'workspace-cafeteria';

/** The demo account's workspaces. */
export const WORKSPACES: Workspace[] = [
  { id: MAIN_WORKSPACE_ID, name: 'Demo Cafeteria', kind: 'business', role: 'owner' },
  { id: 'workspace-iqub', name: 'Neighborhood Iqub', kind: 'business', role: 'collector' },
  { id: 'workspace-shop', name: 'Partner Shop', kind: 'business', role: 'cashier' },
  { id: 'workspace-personal', name: 'My personal account', kind: 'personal', role: 'owner' },
];

/** Other people in each of the demo account's workspaces. */
export const OTHER_MEMBERS: Record<string, Omit<TeamMember, 'isYou'>[]> = {
  'workspace-cafeteria': [
    { id: 'member-hana', name: 'Hana M.', phone: '+251911000001', role: 'admin', status: 'active' },
    { id: 'member-almaz', name: 'Almaz T.', phone: '+251911000002', role: 'cashier', status: 'active' },
    { id: 'member-dawit', name: 'Dawit K.', phone: '+251911000003', role: 'viewer', status: 'active' },
  ],
  'workspace-iqub': [
    { id: 'member-samuel', name: 'Samuel B.', phone: '+251911000004', role: 'owner', status: 'active' },
  ],
  'workspace-shop': [
    { id: 'member-meron', name: 'Meron A.', phone: '+251911000005', role: 'owner', status: 'active' },
  ],
  'workspace-personal': [],
};

export type Account = {
  id: string;
  fullName: string;
  /** Normalized Ethiopian number, +251XXXXXXXXX. */
  phone: string;
  /** salt$hash. Never the password itself. */
  passwordHash: string;
  /** False until the phone number is confirmed with a code. */
  verified: boolean;
  /** Raising this signs the account out everywhere. */
  tokenVersion: number;
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
};

export const DEMO_ACCOUNT_ID = 'user-demo';
export const DEMO_PHONE = '+251911000000';
export const DEMO_PASSWORD = 'Demo@1234';

export const accounts: Account[] = [
  {
    id: DEMO_ACCOUNT_ID,
    fullName: 'Demo User',
    phone: DEMO_PHONE,
    passwordHash: hashPassword(DEMO_PASSWORD, 'demo-salt'),
    verified: true,
    tokenVersion: 1,
    workspaces: WORKSPACES,
    activeWorkspaceId: MAIN_WORKSPACE_ID,
  },
];

// The mock starts with the demo account signed in so every test and screen has
// data. The real app signs out on start unless it holds a valid refresh token.
let currentAccountId: string | null = DEMO_ACCOUNT_ID;

export function currentAccountOrNull(): Account | null {
  return accounts.find((a) => a.id === currentAccountId) ?? null;
}

/** Every call that needs a signed-in person goes through this. */
export function currentAccount(): Account {
  const account = currentAccountOrNull();
  if (!account) {
    throw new Error('unauthenticated');
  }
  return account;
}

export function setCurrentAccount(id: string | null): void {
  currentAccountId = id;
}

export function activeUser(): UserProfile {
  const account = currentAccount();
  return { id: account.id, fullName: account.fullName, phone: account.phone };
}

export function activeWorkspaceId(): string {
  const account = currentAccount();
  if (!account.activeWorkspaceId) {
    throw new Error('no_workspace');
  }
  return account.activeWorkspaceId;
}

export function activeWorkspace(): Workspace {
  const account = currentAccount();
  const workspace = account.workspaces.find((w) => w.id === account.activeWorkspaceId);
  if (!workspace) {
    throw new Error('no_workspace');
  }
  return workspace;
}

export function setActiveWorkspace(id: string): void {
  const account = currentAccount();
  if (!account.workspaces.some((w) => w.id === id)) {
    throw new Error('not_found');
  }
  account.activeWorkspaceId = id;
}

export function addWorkspace(workspace: Workspace): void {
  const account = currentAccount();
  account.workspaces = [...account.workspaces, workspace];
  account.activeWorkspaceId = workspace.id;
}

export function findWorkspaceById(id: string): Workspace | undefined {
  for (const account of accounts) {
    const found = account.workspaces.find((w) => w.id === id);
    if (found) {
      return found;
    }
  }
  return undefined;
}

/**
 * Always reflects the ACTIVE workspace, so existing code that reads
 * `mockWorkspace.role` or `.name` keeps working after a switch.
 * Reads and writes go to the plain workspace object. Never return this proxy
 * as data; return a copy of `activeWorkspace()` instead.
 */
export const mockWorkspace: Workspace = new Proxy({} as Workspace, {
  get: (_target, prop) => Reflect.get(activeWorkspace(), prop),
  set: (_target, prop, value) => Reflect.set(activeWorkspace(), prop, value),
});
__JOP_EOF__

write_file "src/services/mock/store.ts"
cat > "src/services/mock/store.ts" <<'__JOP_EOF__'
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
__JOP_EOF__

write_file "src/services/mock/home-service.ts"
cat > "src/services/mock/home-service.ts" <<'__JOP_EOF__'
import { isSameDay, startOfDay } from '@/lib/time';
import type { HomeService } from '@/services/types';
import type { DailyTotal, HomeSummary } from '@/types/domain';

import { delay } from './helpers';
import { store } from './store';
import { activeUser, activeWorkspace } from './workspaces';

export const mockHomeService: HomeService = {
  async getSession() {
    await delay(400);
    return { user: activeUser(), workspace: { ...activeWorkspace() } };
  },

  async getSummary() {
    await delay(400);
    const now = new Date();

    // Only confirmed payments count toward the total. Pending is reported
    // separately and is never added into the confirmed amount.
    const confirmedToday = store.transactions.filter(
      (tx) =>
        tx.direction === 'received' &&
        tx.status === 'confirmed' &&
        isSameDay(new Date(tx.createdAt), now),
    );
    const pending = store.transactions.filter(
      (tx) => tx.direction === 'received' && tx.status === 'pending',
    );

    const summary: HomeSummary = {
      confirmedMinor: confirmedToday.reduce((sum, tx) => sum + tx.amountMinor, 0),
      confirmedCount: confirmedToday.length,
      pendingMinor: pending.reduce((sum, tx) => sum + tx.amountMinor, 0),
      pendingCount: pending.length,
      currency: 'ETB',
    };
    return summary;
  },

  async getRecentTransactions(_workspaceId, limit) {
    await delay(400);
    return [...store.transactions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async getWeeklyTotals() {
    await delay(400);
    const today = startOfDay(new Date());
    const totals: DailyTotal[] = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(today);
      day.setDate(today.getDate() - offset);

      const confirmedMinor = store.transactions
        .filter(
          (tx) =>
            tx.direction === 'received' &&
            tx.status === 'confirmed' &&
            isSameDay(new Date(tx.createdAt), day),
        )
        .reduce((sum, tx) => sum + tx.amountMinor, 0);

      totals.push({ dateISO: day.toISOString(), confirmedMinor });
    }
    return totals;
  },

  async getProviders() {
    await delay(400);
    return [...store.providers];
  },

  async getUnreadNotificationCount() {
    await delay(150);
    return 2;
  },
};
__JOP_EOF__

write_file "src/services/mock/session-service.ts"
cat > "src/services/mock/session-service.ts" <<'__JOP_EOF__'
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { NO_CAPABILITIES, capabilitiesFor } from '@/lib/permissions';
import type { SessionService } from '@/services/types';
import type { SessionInfo, Workspace } from '@/types/domain';

import { delay } from './helpers';
import {
  activeUser,
  addWorkspace,
  currentAccount,
  setActiveWorkspace,
} from './workspaces';

const MAX_WORKSPACES = 10;
let workspaceCounter = 0;

function snapshot(): SessionInfo {
  const account = currentAccount();
  const active = account.workspaces.find((w) => w.id === account.activeWorkspaceId);
  return {
    user: activeUser(),
    workspaces: account.workspaces.map((w) => ({ ...w })),
    activeWorkspaceId: active?.id ?? null,
    capabilities: active ? capabilitiesFor(active.role) : NO_CAPABILITIES,
  };
}

export const mockSessionService: SessionService = {
  async getSession() {
    await delay(150);
    return snapshot();
  },

  async createWorkspace(input) {
    await delay(500);
    const account = currentAccount();
    const name = input.name.trim();
    if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
      throw new Error('invalid_name');
    }
    if (input.kind !== 'business' && input.kind !== 'personal') {
      throw new Error('invalid_kind');
    }
    if (account.workspaces.length >= MAX_WORKSPACES) {
      throw new Error('too_many_workspaces');
    }
    workspaceCounter += 1;
    const workspace: Workspace = {
      id: `ws-${workspaceCounter}`,
      name,
      kind: input.kind,
      // Whoever creates a workspace owns it.
      role: 'owner',
    };
    addWorkspace(workspace);
    return snapshot();
  },

  async switchWorkspace(workspaceId) {
    await delay(250);
    // The server only switches to a workspace the person belongs to.
    setActiveWorkspace(workspaceId);
    return snapshot();
  },
};
__JOP_EOF__

write_file "src/services/mock/team-service.ts"
cat > "src/services/mock/team-service.ts" <<'__JOP_EOF__'
import { ALL_ROLES, assignableRoles, canModifyMember } from '@/lib/permissions';
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { normalizeEthiopianPhone } from '@/lib/phone';
import type { TeamService } from '@/services/types';
import type { TeamMember, WorkspaceRole } from '@/types/domain';

import { delay } from './helpers';
import { store } from './store';
import { activeUser, activeWorkspace } from './workspaces';

const MAX_TEAM_MEMBERS = 50;

// Every rule is repeated here on each call: the real server must never trust
// the app to have hidden a button.
function actorRole(): WorkspaceRole {
  return activeWorkspace().role;
}

function assertCanManageTeam(): void {
  if (assignableRoles(actorRole()).length === 0) {
    throw new Error('forbidden');
  }
}

function assertGrantable(role: WorkspaceRole): void {
  if (!ALL_ROLES.includes(role) || role === 'owner') {
    throw new Error('invalid_role');
  }
  if (!assignableRoles(actorRole()).includes(role)) {
    throw new Error('forbidden');
  }
}

/** The "you" row always shows your real role in this workspace. */
function withLiveRole(member: TeamMember): TeamMember {
  if (!member.isYou) {
    return member;
  }
  const you = activeUser();
  return { ...member, name: you.fullName, phone: you.phone, role: actorRole() };
}

function findMember(memberId: string): TeamMember {
  const member = store.team.find((m) => m.id === memberId);
  if (!member) {
    throw new Error('not_found');
  }
  return withLiveRole(member);
}

function assertCanModify(member: TeamMember): void {
  if (member.isYou) {
    throw new Error('self');
  }
  if (!canModifyMember(actorRole(), member.role)) {
    throw new Error('forbidden');
  }
}

export const mockTeamService: TeamService = {
  async list() {
    await delay(300);
    const role = actorRole();
    return {
      members: store.team.map(withLiveRole),
      myRole: role,
      canManage: assignableRoles(role).length > 0,
      assignableRoles: assignableRoles(role),
    };
  },

  async invite(input) {
    await delay(400);
    assertCanManageTeam();
    assertGrantable(input.role);

    const name = input.name.trim();
    if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
      throw new Error('invalid_name');
    }
    const phone = normalizeEthiopianPhone(input.phone);
    if (phone === null) {
      throw new Error('invalid_phone');
    }
    if (store.team.some((m) => m.phone === phone)) {
      throw new Error('duplicate_member');
    }
    if (store.team.length >= MAX_TEAM_MEMBERS) {
      throw new Error('too_many_members');
    }

    store.counters.member += 1;
    const member: TeamMember = {
      id: `member-${store.counters.member}`,
      name,
      phone,
      role: input.role,
      status: 'invited',
      isYou: false,
    };
    store.team = [...store.team, member];
    return member;
  },

  async changeRole(memberId, role) {
    await delay(300);
    assertCanManageTeam();
    const member = findMember(memberId);
    assertCanModify(member);
    assertGrantable(role);
    store.team = store.team.map((m) => (m.id === memberId ? { ...m, role } : m));
  },

  async remove(memberId) {
    await delay(300);
    assertCanManageTeam();
    const member = findMember(memberId);
    assertCanModify(member);
    store.team = store.team.filter((m) => m.id !== memberId);
  },
};
__JOP_EOF__

write_file "src/services/mock/auth-store.ts"
cat > "src/services/mock/auth-store.ts" <<'__JOP_EOF__'
/** In-memory state of the mock auth server. Exported so tests can move time. */
export const TEST_MODE = true;

export const OTP_TTL_MS = 5 * 60_000;
export const RESEND_COOLDOWN_MS = 30_000;
export const MAX_OTP_ATTEMPTS = 5;
export const MAX_LOGIN_FAILURES = 5;
export const LOGIN_LOCK_MS = 60_000;

export type OtpRecord = {
  code: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
};

export const authStore = {
  /** Keyed by "register:+2519…" or "reset:+2519…". */
  otps: new Map<string, OtpRecord>(),
  failedLogins: new Map<string, { count: number; lockedUntil: number }>(),
  /** Refresh tokens that were used up (rotation) or signed out. */
  revoked: new Set<string>(),
  /** What the mock SMS service "sent". A real one would hand these to an SMS provider. */
  smsOutbox: [] as { to: string; text: string; at: number }[],
  counters: { account: 0, nonce: 0 },
};
__JOP_EOF__

write_file "src/services/mock/auth-service.ts"
cat > "src/services/mock/auth-service.ts" <<'__JOP_EOF__'
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { checkPassword } from '@/lib/password';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { ServiceError } from '@/services/errors';
import type { AuthService, OtpChallenge, OtpPurpose } from '@/services/types';

import {
  LOGIN_LOCK_MS,
  MAX_LOGIN_FAILURES,
  MAX_OTP_ATTEMPTS,
  OTP_TTL_MS,
  RESEND_COOLDOWN_MS,
  TEST_MODE,
  authStore,
} from './auth-store';
import { hashPassword, mockHash, verifyPassword } from './crypto';
import { delay } from './helpers';
import {
  accounts,
  currentAccount,
  setCurrentAccount,
  type Account,
} from './workspaces';

// ---------- helpers ----------

function requirePhone(input: string): string {
  const phone = normalizeEthiopianPhone(input);
  if (phone === null) {
    throw new ServiceError('invalid_phone');
  }
  return phone;
}

function requireName(input: string): string {
  const name = input.trim();
  if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
    throw new ServiceError('invalid_name');
  }
  return name;
}

function requireStrongPassword(password: string): void {
  if (checkPassword(password) !== null) {
    throw new ServiceError('weak_password');
  }
}

function newSalt(): string {
  authStore.counters.nonce += 1;
  return mockHash(`salt:${authStore.counters.nonce}:${Math.random()}`).slice(0, 8);
}

function findByPhone(phone: string): Account | undefined {
  return accounts.find((a) => a.phone === phone);
}

// ---------- one-time codes ----------

function newCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function otpKey(purpose: OtpPurpose, phone: string): string {
  return `${purpose}:${phone}`;
}

function challengeFor(now: number, code?: string): OtpChallenge {
  return {
    expiresAt: new Date(now + OTP_TTL_MS).toISOString(),
    resendAvailableAt: new Date(now + RESEND_COOLDOWN_MS).toISOString(),
    // Only in test mode. A real server never sends the code back to the app.
    testCode: TEST_MODE ? code : undefined,
  };
}

/** Sends a fresh code, unless one was sent too recently. */
function sendOtp(purpose: OtpPurpose, phone: string): OtpChallenge {
  const now = Date.now();
  const key = otpKey(purpose, phone);
  const existing = authStore.otps.get(key);
  if (existing && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    throw new ServiceError('resend_wait', wait);
  }
  const code = newCode();
  authStore.otps.set(key, { code, expiresAt: now + OTP_TTL_MS, lastSentAt: now, attempts: 0 });
  authStore.smsOutbox.push({
    to: phone,
    text: `Jimma Open Pay code: ${code}. It expires in 5 minutes.`,
    at: now,
  });
  return challengeFor(now, code);
}

/** Checks a code. A right code is used up; too many wrong ones lock it. */
function checkOtp(purpose: OtpPurpose, phone: string, code: string): void {
  const key = otpKey(purpose, phone);
  const record = authStore.otps.get(key);
  if (!record) {
    throw new ServiceError('invalid_code');
  }
  if (Date.now() > record.expiresAt) {
    authStore.otps.delete(key);
    throw new ServiceError('code_expired');
  }
  if (record.code !== code.trim()) {
    record.attempts += 1;
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      authStore.otps.delete(key);
      throw new ServiceError('code_locked');
    }
    throw new ServiceError('invalid_code');
  }
  authStore.otps.delete(key);
}

// ---------- tokens ----------

const SIGNING_SECRET = 'mock-signing-secret';

function signature(userId: string, version: number, nonce: number): string {
  return mockHash(`${userId}.${version}.${nonce}.${SIGNING_SECRET}`);
}

/** mock-rt.<userId>.<version>.<nonce>.<signature>. A real server uses opaque random tokens. */
function issueRefreshToken(account: Account): string {
  authStore.counters.nonce += 1;
  const nonce = authStore.counters.nonce;
  return `mock-rt.${account.id}.${account.tokenVersion}.${nonce}.${signature(
    account.id,
    account.tokenVersion,
    nonce,
  )}`;
}

function accountForToken(token: string): Account {
  const parts = token.split('.');
  if (parts.length !== 5 || parts[0] !== 'mock-rt' || authStore.revoked.has(token)) {
    throw new ServiceError('invalid_token');
  }
  const [, userId = '', versionText = '', nonceText = '', sig = ''] = parts;
  const version = Number(versionText);
  const nonce = Number(nonceText);
  if (!Number.isInteger(version) || !Number.isInteger(nonce)) {
    throw new ServiceError('invalid_token');
  }
  if (signature(userId, version, nonce) !== sig) {
    throw new ServiceError('invalid_token');
  }
  const account = accounts.find((a) => a.id === userId);
  // A verified account whose version still matches. A password change or reset
  // raises the version, which signs every other device out.
  if (!account || !account.verified || account.tokenVersion !== version) {
    throw new ServiceError('invalid_token');
  }
  return account;
}

function startSession(account: Account) {
  setCurrentAccount(account.id);
  return { refreshToken: issueRefreshToken(account) };
}

// ---------- the service ----------

export const mockAuthService: AuthService = {
  async register(input) {
    await delay(500);
    const fullName = requireName(input.fullName);
    const phone = requirePhone(input.phone);
    requireStrongPassword(input.password);

    const existing = findByPhone(phone);
    if (existing?.verified) {
      throw new ServiceError('phone_taken');
    }

    // Send the code first: if it is refused (too soon), nothing has changed yet.
    const challenge = sendOtp('register', phone);

    const salt = newSalt();
    if (existing) {
      // Someone who never finished confirming can simply start again.
      existing.fullName = fullName;
      existing.passwordHash = hashPassword(input.password, salt);
    } else {
      authStore.counters.account += 1;
      accounts.push({
        id: `user-${authStore.counters.account}`,
        fullName,
        phone,
        passwordHash: hashPassword(input.password, salt),
        verified: false,
        tokenVersion: 1,
        workspaces: [],
        activeWorkspaceId: null,
      });
    }
    return { phone, ...challenge };
  },

  async verifyRegistration(input) {
    await delay(500);
    const phone = requirePhone(input.phone);
    const account = findByPhone(phone);
    if (!account || account.verified) {
      throw new ServiceError('invalid_code');
    }
    checkOtp('register', phone, input.code);
    account.verified = true;
    return startSession(account);
  },

  async resendOtp(input) {
    await delay(300);
    const phone = requirePhone(input.phone);
    const account = findByPhone(phone);
    if (input.purpose === 'register') {
      if (!account || account.verified) {
        throw new ServiceError('not_found');
      }
      return sendOtp('register', phone);
    }
    // Resetting a password never reveals whether the number is registered.
    return account?.verified ? sendOtp('reset', phone) : challengeFor(Date.now());
  },

  async signIn(input) {
    await delay(500);
    const phone = requirePhone(input.phone);
    const now = Date.now();

    const failures = authStore.failedLogins.get(phone);
    if (failures && failures.lockedUntil > now) {
      throw new ServiceError(
        'too_many_attempts',
        Math.ceil((failures.lockedUntil - now) / 1000),
      );
    }

    const account = findByPhone(phone);
    const passwordOk = account !== undefined && verifyPassword(input.password, account.passwordHash);

    if (!passwordOk) {
      // Unknown numbers count too, so nobody can tell which numbers are registered.
      const count = (failures?.count ?? 0) + 1;
      if (count >= MAX_LOGIN_FAILURES) {
        authStore.failedLogins.set(phone, { count: 0, lockedUntil: now + LOGIN_LOCK_MS });
        throw new ServiceError('too_many_attempts', LOGIN_LOCK_MS / 1000);
      }
      authStore.failedLogins.set(phone, { count, lockedUntil: 0 });
      throw new ServiceError('invalid_credentials');
    }

    authStore.failedLogins.delete(phone);
    if (!account.verified) {
      // Only said after the password was right, so it reveals nothing to a stranger.
      throw new ServiceError('not_verified');
    }
    return startSession(account);
  },

  async requestPasswordReset(input) {
    await delay(400);
    const phone = requirePhone(input.phone);
    const account = findByPhone(phone);
    const challenge = account?.verified ? sendOtp('reset', phone) : challengeFor(Date.now());
    return { phone, ...challenge };
  },

  async resetPassword(input) {
    await delay(500);
    const phone = requirePhone(input.phone);
    requireStrongPassword(input.newPassword);
    const account = findByPhone(phone);
    if (!account || !account.verified) {
      throw new ServiceError('invalid_code');
    }
    checkOtp('reset', phone, input.code);
    account.passwordHash = hashPassword(input.newPassword, newSalt());
    account.tokenVersion += 1; // signs out every device
    authStore.failedLogins.delete(phone);
  },

  async changePassword(input) {
    await delay(500);
    const account = currentAccount();
    if (!verifyPassword(input.currentPassword, account.passwordHash)) {
      throw new ServiceError('wrong_password');
    }
    requireStrongPassword(input.newPassword);
    account.passwordHash = hashPassword(input.newPassword, newSalt());
    account.tokenVersion += 1; // signs the other devices out
    return { refreshToken: issueRefreshToken(account) };
  },

  async restore(refreshToken) {
    await delay(250);
    const account = accountForToken(refreshToken);
    // Rotation: the token just used can never be used again.
    authStore.revoked.add(refreshToken);
    return startSession(account);
  },

  async signOut(refreshToken) {
    await delay(150);
    if (refreshToken) {
      authStore.revoked.add(refreshToken);
    }
    setCurrentAccount(null);
  },
};
__JOP_EOF__

write_file "src/auth/token-storage.ts"
cat > "src/auth/token-storage.ts" <<'__JOP_EOF__'
import * as SecureStore from 'expo-secure-store';

const KEY = 'jop.refreshToken';

/**
 * The refresh token lives in the phone's secure storage (Keychain on iOS,
 * Keystore on Android). Passwords are never stored on the phone at all.
 * If storage fails, the person simply has to log in again next time.
 */
export async function readRefreshToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function saveRefreshToken(token: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, token);
  } catch {
    // Not fatal: the session works now and will need a new login next launch.
  }
}

export async function clearRefreshToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Nothing to clear.
  }
}
__JOP_EOF__

write_file "src/auth/flow-store.ts"
cat > "src/auth/flow-store.ts" <<'__JOP_EOF__'
import type { OtpChallenge, OtpPurpose } from '@/services/types';

/**
 * Remembers the latest code request for each phone number while the person
 * moves between screens, so the next screen can show the resend countdown and
 * (in test mode) the code. It lives in memory only and is never saved.
 */
const challenges = new Map<string, OtpChallenge>();

function key(purpose: OtpPurpose, phone: string): string {
  return `${purpose}:${phone}`;
}

export function rememberChallenge(
  purpose: OtpPurpose,
  phone: string,
  challenge: OtpChallenge,
): void {
  challenges.set(key(purpose, phone), challenge);
}

export function recallChallenge(purpose: OtpPurpose, phone: string): OtpChallenge | null {
  return challenges.get(key(purpose, phone)) ?? null;
}
__JOP_EOF__

write_file "src/session/session-context.tsx"
cat > "src/session/session-context.tsx" <<'__JOP_EOF__'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  clearRefreshToken,
  readRefreshToken,
  saveRefreshToken,
} from '@/auth/token-storage';
import { ErrorState, LoadingIndicator } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { services } from '@/services';
import type {
  Capabilities,
  SessionInfo,
  UserProfile,
  Workspace,
  WorkspaceKind,
} from '@/types/domain';

// ---------- who is signed in ----------

export type AuthStatus = 'signedOut' | 'needsWorkspace' | 'ready';

type AuthValue = {
  status: AuthStatus;
  user: UserProfile | null;
  /** Call after a successful login or verification. Stores the token and loads the session. */
  finishSignIn: (refreshToken: string) => Promise<void>;
  /** Stores a newer token, for example after a password change. */
  replaceRefreshToken: (refreshToken: string) => Promise<void>;
  signOut: () => Promise<void>;
  createWorkspace: (input: { name: string; kind: WorkspaceKind }) => Promise<void>;
};

// ---------- the active workspace (only when fully set up) ----------

type SessionValue = {
  info: SessionInfo;
  workspace: Workspace;
  capabilities: Capabilities;
  switchWorkspace: (workspaceId: string) => Promise<void>;
};

type Phase =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; info: SessionInfo };

const AuthContext = createContext<AuthValue | null>(null);
const SessionContext = createContext<SessionValue | null>(null);

/**
 * Holds the whole session: signed out, signed in without a workspace yet, or
 * ready. On launch it tries to restore the saved session; the screens it
 * guards are chosen by the navigator from `status`.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>({ status: 'loading' });
  const lastReady = useRef<SessionValue | null>(null);

  const bootstrap = useCallback(async () => {
    setPhase({ status: 'loading' });
    const token = await readRefreshToken();
    if (!token) {
      await services.auth.signOut(null).catch(() => undefined);
      setPhase({ status: 'signedOut' });
      return;
    }
    try {
      const session = await services.auth.restore(token);
      await saveRefreshToken(session.refreshToken);
      setPhase({ status: 'signedIn', info: await services.session.getSession() });
    } catch (error) {
      if (error instanceof Error && error.message === 'invalid_token') {
        // The saved login is no longer valid, so ask for a fresh one.
        await clearRefreshToken();
        await services.auth.signOut(null).catch(() => undefined);
        setPhase({ status: 'signedOut' });
      } else {
        setPhase({ status: 'error' });
      }
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const finishSignIn = useCallback(async (refreshToken: string) => {
    await saveRefreshToken(refreshToken);
    setPhase({ status: 'signedIn', info: await services.session.getSession() });
  }, []);

  const replaceRefreshToken = useCallback(async (refreshToken: string) => {
    await saveRefreshToken(refreshToken);
  }, []);

  const signOut = useCallback(async () => {
    const token = await readRefreshToken();
    await services.auth.signOut(token).catch(() => undefined);
    await clearRefreshToken();
    setPhase({ status: 'signedOut' });
  }, []);

  const createWorkspace = useCallback(
    async (input: { name: string; kind: WorkspaceKind }) => {
      setPhase({ status: 'signedIn', info: await services.session.createWorkspace(input) });
    },
    [],
  );

  const switchWorkspace = useCallback(async (workspaceId: string) => {
    setPhase({ status: 'signedIn', info: await services.session.switchWorkspace(workspaceId) });
  }, []);

  const sessionValue = useMemo<SessionValue | null>(() => {
    if (phase.status !== 'signedIn') {
      return null;
    }
    const { info } = phase;
    const workspace = info.workspaces.find((w) => w.id === info.activeWorkspaceId);
    if (!workspace) {
      return null;
    }
    return { info, workspace, capabilities: info.capabilities, switchWorkspace };
  }, [phase, switchWorkspace]);

  // Keep the last ready value so a screen that is still on its way out while
  // the person signs out never reads a missing session.
  if (sessionValue) {
    lastReady.current = sessionValue;
  }

  const authValue = useMemo<AuthValue>(() => {
    const status: AuthStatus =
      phase.status === 'signedIn'
        ? sessionValue
          ? 'ready'
          : 'needsWorkspace'
        : 'signedOut';
    return {
      status,
      user: phase.status === 'signedIn' ? phase.info.user : null,
      finishSignIn,
      replaceRefreshToken,
      signOut,
      createWorkspace,
    };
  }, [phase, sessionValue, finishSignIn, replaceRefreshToken, signOut, createWorkspace]);

  if (phase.status === 'loading' || phase.status === 'error') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {phase.status === 'error' ? (
          <ErrorState
            title={t('home.errorTitle')}
            description={t('home.errorBody')}
            retryLabel={t('common.retry')}
            onRetry={bootstrap}
          />
        ) : (
          <LoadingIndicator label={t('common.loading')} />
        )}
      </View>
    );
  }

  return (
    <AuthContext.Provider value={authValue}>
      <SessionContext.Provider value={sessionValue ?? lastReady.current}>
        {children}
      </SessionContext.Provider>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (value === null) {
    throw new Error('useAuth must be used inside SessionProvider');
  }
  return value;
}

/** Only for screens that need a workspace. They are never shown before one exists. */
export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (value === null) {
    throw new Error('useSession needs a signed-in person with a workspace');
  }
  return value;
}
__JOP_EOF__

write_file "src/features/auth/auth-errors.ts"
cat > "src/features/auth/auth-errors.ts" <<'__JOP_EOF__'
import type { TFunction } from 'i18next';

import { checkPassword } from '@/lib/password';
import { ServiceError } from '@/services/errors';

/** Turns a server error into a message the person can act on. */
export function authErrorMessage(t: TFunction, error: unknown): string {
  const code = error instanceof Error ? error.message : 'failed';
  const seconds = error instanceof ServiceError ? (error.retryAfterSeconds ?? 0) : 0;
  return t(`auth.errors.${code}`, {
    seconds,
    defaultValue: t('auth.errors.failed'),
  });
}

/** The specific password problem, for instant feedback before asking the server. */
export function passwordProblemMessage(t: TFunction, password: string): string | undefined {
  const problem = checkPassword(password);
  return problem ? t(`auth.passwordProblem.${problem}`) : undefined;
}
__JOP_EOF__

write_file "src/features/auth/use-otp-challenge.ts"
cat > "src/features/auth/use-otp-challenge.ts" <<'__JOP_EOF__'
import { useCallback, useState } from 'react';

import { recallChallenge, rememberChallenge } from '@/auth/flow-store';
import { useCountdown } from '@/hooks/use-countdown';
import { services } from '@/services';
import type { OtpChallenge, OtpPurpose } from '@/services/types';

/** Tracks the current code request for a phone number, with the resend countdown. */
export function useOtpChallenge(purpose: OtpPurpose, phone: string) {
  const [challenge, setChallenge] = useState<OtpChallenge | null>(() =>
    recallChallenge(purpose, phone),
  );
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const { remainingMs } = useCountdown(challenge?.resendAvailableAt ?? null);
  const secondsLeft = remainingMs === null ? 0 : Math.ceil(remainingMs / 1000);

  const resend = useCallback(async () => {
    setResending(true);
    setError(null);
    try {
      const next = await services.auth.resendOtp({ phone, purpose });
      rememberChallenge(purpose, phone, next);
      setChallenge(next);
    } catch (e) {
      setError(e);
    } finally {
      setResending(false);
    }
  }, [phone, purpose]);

  return {
    challenge,
    resend,
    resending,
    error,
    secondsLeft,
    canResend: secondsLeft === 0 && !resending,
  };
}
__JOP_EOF__

write_file "src/features/auth/otp-panel.tsx"
cat > "src/features/auth/otp-panel.tsx" <<'__JOP_EOF__'
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppCard, TestBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatRemaining } from '@/lib/time';

import { authErrorMessage } from './auth-errors';
import type { useOtpChallenge } from './use-otp-challenge';

export type OtpPanelProps = {
  otp: ReturnType<typeof useOtpChallenge>;
};

/** Shows the test code (test mode only) and the "Resend code" control. */
export function OtpPanel({ otp }: OtpPanelProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      {otp.challenge?.testCode ? (
        <AppCard style={styles.testCard}>
          <View style={styles.row}>
            <ThemedText type="smallBold">{t('auth.testCodeTitle')}</ThemedText>
            <TestBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('auth.testCodeBody', { code: otp.challenge.testCode })}
          </ThemedText>
        </AppCard>
      ) : null}

      {otp.error ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {authErrorMessage(t, otp.error)}
        </ThemedText>
      ) : null}

      <AppButton
        title={
          otp.secondsLeft > 0
            ? t('auth.resendIn', { time: formatRemaining(otp.secondsLeft * 1000) })
            : t('auth.resend')
        }
        variant="secondary"
        loading={otp.resending}
        disabled={!otp.canResend}
        onPress={otp.resend}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  testCard: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
__JOP_EOF__

write_file "src/features/auth/welcome-screen.tsx"
cat > "src/features/auth/welcome-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, ChoiceChips, ScreenContainer } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { setAppLanguage, type AppLanguage } from '@/i18n';

const LANGUAGES: { value: AppLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'om', label: 'Afaan Oromoo' },
];

export default function WelcomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const language: AppLanguage = i18n.language === 'om' ? 'om' : 'en';

  return (
    <ScreenContainer hasTabBar={false}>
      <View style={styles.language}>
        <ChoiceChips
          options={LANGUAGES}
          value={language}
          onChange={(value) => void setAppLanguage(value)}
        />
      </View>

      <View style={styles.hero}>
        <View style={[styles.logo, { backgroundColor: theme.primaryLight }]}>
          <Ionicons name="wallet" size={48} color={theme.primary} />
        </View>
        <ThemedText type="title" style={styles.center}>
          Jimma Open Pay
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {t('auth.tagline')}
        </ThemedText>
      </View>

      <View style={styles.actions}>
        <AppButton
          title={t('auth.createAccount')}
          size="lg"
          onPress={() => router.push('/register')}
        />
        <AppButton
          title={t('auth.login')}
          variant="secondary"
          size="lg"
          onPress={() => router.push('/login')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  language: {
    alignItems: 'flex-end',
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.five,
  },
  logo: {
    width: 104,
    height: 104,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  actions: {
    gap: Spacing.three,
  },
});
__JOP_EOF__

write_file "src/features/auth/login-screen.tsx"
cat > "src/features/auth/login-screen.tsx" <<'__JOP_EOF__'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  AppInput,
  ScreenContainer,
  TestBadge,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { services } from '@/services';
import { useAuth } from '@/session/session-context';

import { authErrorMessage } from './auth-errors';

// Test mode only: the demo account that ships with the simulated server.
const DEMO_PHONE = '0911000000';
const DEMO_PASSWORD = 'Demo@1234';

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { finishSignIn } = useAuth();
  const params = useLocalSearchParams<{ reset?: string }>();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin() {
    setError(undefined);
    const normalized = normalizeEthiopianPhone(phone);
    if (normalized === null) {
      setPhoneError(t('auth.errors.invalid_phone'));
      return;
    }
    setPhoneError(undefined);

    setSubmitting(true);
    try {
      const session = await services.auth.signIn({ phone, password });
      // The navigator switches to the app on its own once the session is loaded.
      await finishSignIn(session.refreshToken);
    } catch (e) {
      if (e instanceof Error && e.message === 'not_verified') {
        // The password was right but the phone was never confirmed.
        router.push({ pathname: '/verify', params: { phone: normalized } });
      } else {
        setError(authErrorMessage(t, e));
      }
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.login')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.loginTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('auth.loginSubtitle')}</ThemedText>
      </View>

      {params.reset === '1' ? (
        <AppCard>
          <ThemedText type="smallBold" themeColor="successText">
            {t('auth.resetDone')}
          </ThemedText>
        </AppCard>
      ) : null}

      <AppInput
        label={t('auth.phone')}
        placeholder="09XXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setPhoneError(undefined);
        }}
        error={phoneError}
      />
      <AppInput
        label={t('auth.password')}
        secureTextEntry
        autoComplete="password"
        textContentType="password"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setError(undefined);
        }}
        error={error}
      />

      <Pressable
        onPress={() => router.push('/forgot-password')}
        accessibilityRole="link"
        hitSlop={8}
        style={styles.forgot}
      >
        <ThemedText type="linkPrimary">{t('auth.forgot')}</ThemedText>
      </Pressable>

      <AppButton
        title={t('auth.login')}
        size="lg"
        loading={submitting}
        disabled={phone.trim() === '' || password === ''}
        onPress={handleLogin}
      />

      <AppCard style={styles.demo}>
        <View style={styles.row}>
          <ThemedText type="smallBold">{t('auth.demoTitle')}</ThemedText>
          <TestBadge />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {t('auth.demoBody', { phone: DEMO_PHONE, password: DEMO_PASSWORD })}
        </ThemedText>
        <AppButton
          title={t('auth.demoFill')}
          variant="secondary"
          onPress={() => {
            setPhone(DEMO_PHONE);
            setPassword(DEMO_PASSWORD);
            setError(undefined);
            setPhoneError(undefined);
          }}
        />
      </AppCard>

      <View style={styles.footer}>
        <ThemedText themeColor="textSecondary">{t('auth.noAccount')}</ThemedText>
        <Pressable onPress={() => router.replace('/register')} accessibilityRole="link" hitSlop={8}>
          <ThemedText type="linkPrimary">{t('auth.createAccount')}</ThemedText>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
  forgot: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.two,
  },
  demo: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
__JOP_EOF__

write_file "src/features/auth/register-screen.tsx"
cat > "src/features/auth/register-screen.tsx" <<'__JOP_EOF__'
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { rememberChallenge } from '@/auth/flow-store';
import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppHeader,
  AppInput,
  ScreenContainer,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { services } from '@/services';

import { authErrorMessage, passwordProblemMessage } from './auth-errors';

export default function RegisterScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    password?: string;
    confirm?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleRegister() {
    setSubmitError(undefined);
    const name = fullName.trim();
    const normalized = normalizeEthiopianPhone(phone);

    const next = {
      name:
        name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH
          ? t('auth.errors.invalid_name')
          : undefined,
      phone: normalized === null ? t('auth.errors.invalid_phone') : undefined,
      password: passwordProblemMessage(t, password),
      confirm: password !== confirm ? t('auth.errors.password_mismatch') : undefined,
    };
    setErrors(next);
    if (next.name || next.phone || next.password || next.confirm || normalized === null) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await services.auth.register({ fullName: name, phone, password });
      rememberChallenge('register', result.phone, result);
      router.push({ pathname: '/verify', params: { phone: result.phone } });
    } catch (e) {
      setSubmitError(authErrorMessage(t, e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.createAccount')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.registerTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('auth.registerSubtitle')}</ThemedText>
      </View>

      <AppInput
        label={t('auth.fullName')}
        autoComplete="name"
        value={fullName}
        onChangeText={(value) => {
          setFullName(value);
          setErrors((e) => ({ ...e, name: undefined }));
        }}
        error={errors.name}
      />
      <AppInput
        label={t('auth.phone')}
        placeholder="09XXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setErrors((e) => ({ ...e, phone: undefined }));
        }}
        error={errors.phone}
        helperText={t('auth.phoneHint')}
      />
      <AppInput
        label={t('auth.password')}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setErrors((e) => ({ ...e, password: undefined }));
        }}
        error={errors.password}
        helperText={t('auth.passwordRules')}
      />
      <AppInput
        label={t('auth.confirmPassword')}
        secureTextEntry
        autoComplete="new-password"
        value={confirm}
        onChangeText={(value) => {
          setConfirm(value);
          setErrors((e) => ({ ...e, confirm: undefined }));
        }}
        error={errors.confirm}
      />

      {submitError ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={t('auth.createAccount')}
        size="lg"
        loading={submitting}
        onPress={handleRegister}
      />

      <View style={styles.footer}>
        <ThemedText themeColor="textSecondary">{t('auth.haveAccount')}</ThemedText>
        <Pressable onPress={() => router.replace('/login')} accessibilityRole="link" hitSlop={8}>
          <ThemedText type="linkPrimary">{t('auth.login')}</ThemedText>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
__JOP_EOF__

write_file "src/features/auth/verify-screen.tsx"
cat > "src/features/auth/verify-screen.tsx" <<'__JOP_EOF__'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppHeader, AppInput, ScreenContainer } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatPhone } from '@/lib/phone';
import { services } from '@/services';
import { useAuth } from '@/session/session-context';

import { authErrorMessage } from './auth-errors';
import { OtpPanel } from './otp-panel';
import { useOtpChallenge } from './use-otp-challenge';

export default function VerifyScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { finishSignIn } = useAuth();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const otp = useOtpChallenge('register', phone);

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleVerify() {
    setError(undefined);
    setSubmitting(true);
    try {
      const session = await services.auth.verifyRegistration({ phone, code });
      // The navigator moves on (to onboarding, or the app) once this finishes.
      await finishSignIn(session.refreshToken);
    } catch (e) {
      setError(authErrorMessage(t, e));
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.verifyTitle')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.verifyTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {t('auth.verifySubtitle', { phone: formatPhone(phone) })}
        </ThemedText>
      </View>

      <AppInput
        label={t('auth.code')}
        placeholder="000000"
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={(value) => {
          setCode(value.replace(/\D/g, ''));
          setError(undefined);
        }}
        error={error}
        autoFocus
      />

      <AppButton
        title={t('auth.verify')}
        size="lg"
        loading={submitting}
        disabled={code.length !== 6}
        onPress={handleVerify}
      />

      <OtpPanel otp={otp} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
});
__JOP_EOF__

write_file "src/features/auth/forgot-password-screen.tsx"
cat > "src/features/auth/forgot-password-screen.tsx" <<'__JOP_EOF__'
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { rememberChallenge } from '@/auth/flow-store';
import { ThemedText } from '@/components/themed-text';
import { AppButton, AppHeader, AppInput, ScreenContainer } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { services } from '@/services';

import { authErrorMessage } from './auth-errors';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleSend() {
    if (normalizeEthiopianPhone(phone) === null) {
      setError(t('auth.errors.invalid_phone'));
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      const result = await services.auth.requestPasswordReset({ phone });
      rememberChallenge('reset', result.phone, result);
      router.push({ pathname: '/reset-password', params: { phone: result.phone } });
    } catch (e) {
      setError(authErrorMessage(t, e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.forgotTitle')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.forgotTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('auth.forgotSubtitle')}</ThemedText>
      </View>

      <AppInput
        label={t('auth.phone')}
        placeholder="09XXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setError(undefined);
        }}
        error={error}
        autoFocus
      />

      <AppButton
        title={t('auth.sendCode')}
        size="lg"
        loading={submitting}
        disabled={phone.trim() === ''}
        onPress={handleSend}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
});
__JOP_EOF__

write_file "src/features/auth/reset-password-screen.tsx"
cat > "src/features/auth/reset-password-screen.tsx" <<'__JOP_EOF__'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppHeader, AppInput, ScreenContainer } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatPhone } from '@/lib/phone';
import { services } from '@/services';

import { authErrorMessage, passwordProblemMessage } from './auth-errors';
import { OtpPanel } from './otp-panel';
import { useOtpChallenge } from './use-otp-challenge';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const otp = useOtpChallenge('reset', phone);

  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ code?: string; password?: string; confirm?: string }>(
    {},
  );
  const [submitting, setSubmitting] = useState(false);

  async function handleReset() {
    const next = {
      password: passwordProblemMessage(t, password),
      confirm: password !== confirm ? t('auth.errors.password_mismatch') : undefined,
      code: undefined as string | undefined,
    };
    setErrors(next);
    if (next.password || next.confirm) {
      return;
    }

    setSubmitting(true);
    try {
      await services.auth.resetPassword({ phone, code, newPassword: password });
      router.replace({ pathname: '/login', params: { reset: '1' } });
    } catch (e) {
      setErrors({ code: authErrorMessage(t, e) });
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.resetTitle')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.resetTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {t('auth.resetSubtitle', { phone: formatPhone(phone) })}
        </ThemedText>
      </View>

      <AppInput
        label={t('auth.code')}
        placeholder="000000"
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={(value) => {
          setCode(value.replace(/\D/g, ''));
          setErrors((e) => ({ ...e, code: undefined }));
        }}
        error={errors.code}
      />
      <AppInput
        label={t('auth.newPassword')}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setErrors((e) => ({ ...e, password: undefined }));
        }}
        error={errors.password}
        helperText={t('auth.passwordRules')}
      />
      <AppInput
        label={t('auth.confirmPassword')}
        secureTextEntry
        autoComplete="new-password"
        value={confirm}
        onChangeText={(value) => {
          setConfirm(value);
          setErrors((e) => ({ ...e, confirm: undefined }));
        }}
        error={errors.confirm}
      />

      <AppButton
        title={t('auth.resetSubmit')}
        size="lg"
        loading={submitting}
        disabled={code.length !== 6}
        onPress={handleReset}
      />

      <OtpPanel otp={otp} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
});
__JOP_EOF__

write_file "src/features/auth/onboarding-screen.tsx"
cat > "src/features/auth/onboarding-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppInput, IconCircle, ScreenContainer } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { useAuth } from '@/session/session-context';
import type { WorkspaceKind } from '@/types/domain';

import { authErrorMessage } from './auth-errors';

export default function OnboardingScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { user, createWorkspace, signOut } = useAuth();

  const [kind, setKind] = useState<WorkspaceKind>('business');
  const [businessName, setBusinessName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleContinue() {
    setSubmitError(undefined);
    // A personal account takes the person's own name.
    const name = (kind === 'business' ? businessName : (user?.fullName ?? '')).trim();
    if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
      setNameError(t('auth.errors.invalid_name'));
      return;
    }
    setNameError(undefined);

    setSubmitting(true);
    try {
      // The navigator moves into the app on its own once the workspace exists.
      await createWorkspace({ name, kind });
    } catch (e) {
      setSubmitError(authErrorMessage(t, e));
      setSubmitting(false);
    }
  }

  const options: { value: WorkspaceKind; icon: 'storefront-outline' | 'person-outline' }[] = [
    { value: 'business', icon: 'storefront-outline' },
    { value: 'personal', icon: 'person-outline' },
  ];

  return (
    <ScreenContainer hasTabBar={false}>
      <View style={styles.intro}>
        <ThemedText type="title">
          {t('auth.onboarding.title', { name: user?.fullName ?? '' })}
        </ThemedText>
        <ThemedText themeColor="textSecondary">{t('auth.onboarding.subtitle')}</ThemedText>
      </View>

      <View style={styles.options}>
        {options.map((option) => {
          const selected = kind === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => setKind(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={t(`auth.onboarding.${option.value}`)}
              style={[
                styles.option,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}
            >
              <IconCircle name={option.icon} size={44} />
              <View style={styles.optionText}>
                <ThemedText type="subtitle">{t(`auth.onboarding.${option.value}`)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t(`auth.onboarding.${option.value}Body`)}
                </ThemedText>
              </View>
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={24}
                color={selected ? theme.primary : theme.muted}
              />
            </Pressable>
          );
        })}
      </View>

      {kind === 'business' ? (
        <AppInput
          label={t('auth.onboarding.businessName')}
          placeholder={t('auth.onboarding.businessNamePlaceholder')}
          value={businessName}
          onChangeText={(value) => {
            setBusinessName(value);
            setNameError(undefined);
          }}
          error={nameError}
          maxLength={MAX_NAME_LENGTH}
        />
      ) : null}

      {submitError ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={t('auth.onboarding.continue')}
        size="lg"
        loading={submitting}
        onPress={handleContinue}
      />
      <AppButton title={t('auth.logout.button')} variant="ghost" onPress={() => void signOut()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
  options: {
    gap: Spacing.three,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 2,
    borderRadius: Radius.lg,
    padding: Spacing.three,
  },
  optionText: {
    flex: 1,
    gap: Spacing.half,
  },
});
__JOP_EOF__

write_file "src/features/auth/change-password-screen.tsx"
cat > "src/features/auth/change-password-screen.tsx" <<'__JOP_EOF__'
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppCard, AppHeader, AppInput, ScreenContainer } from '@/components/ui';
import { services } from '@/services';
import { useAuth } from '@/session/session-context';

import { authErrorMessage, passwordProblemMessage } from './auth-errors';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { replaceRefreshToken } = useAuth();

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleChange() {
    setDone(false);
    const problems = {
      current: undefined as string | undefined,
      next: passwordProblemMessage(t, next),
      confirm: next !== confirm ? t('auth.errors.password_mismatch') : undefined,
    };
    setErrors(problems);
    if (problems.next || problems.confirm) {
      return;
    }

    setSubmitting(true);
    try {
      // The other devices are signed out; this one gets a fresh token.
      const session = await services.auth.changePassword({
        currentPassword: current,
        newPassword: next,
      });
      await replaceRefreshToken(session.refreshToken);
      setCurrent('');
      setNext('');
      setConfirm('');
      setDone(true);
    } catch (e) {
      setErrors({ current: authErrorMessage(t, e) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.changePassword.title')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <AppInput
        label={t('auth.currentPassword')}
        secureTextEntry
        autoComplete="current-password"
        value={current}
        onChangeText={(value) => {
          setCurrent(value);
          setErrors((e) => ({ ...e, current: undefined }));
        }}
        error={errors.current}
      />
      <AppInput
        label={t('auth.newPassword')}
        secureTextEntry
        autoComplete="new-password"
        value={next}
        onChangeText={(value) => {
          setNext(value);
          setErrors((e) => ({ ...e, next: undefined }));
        }}
        error={errors.next}
        helperText={t('auth.passwordRules')}
      />
      <AppInput
        label={t('auth.confirmPassword')}
        secureTextEntry
        autoComplete="new-password"
        value={confirm}
        onChangeText={(value) => {
          setConfirm(value);
          setErrors((e) => ({ ...e, confirm: undefined }));
        }}
        error={errors.confirm}
      />

      <ThemedText type="small" themeColor="textSecondary">
        {t('auth.changePassword.hint')}
      </ThemedText>

      {done ? (
        <AppCard>
          <ThemedText type="smallBold" themeColor="successText" accessibilityRole="alert">
            {t('auth.changePassword.done')}
          </ThemedText>
        </AppCard>
      ) : null}

      <AppButton
        title={t('auth.changePassword.submit')}
        size="lg"
        loading={submitting}
        disabled={current === '' || next === '' || confirm === ''}
        onPress={handleChange}
      />
    </ScreenContainer>
  );
}
__JOP_EOF__

write_file "src/features/profile/profile-screen.tsx"
cat > "src/features/profile/profile-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  ChoiceChips,
  ConfirmationDialog,
  IconCircle,
  ListRow,
  ScreenContainer,
  SectionHeader,
  TestBadge,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { setAppLanguage, type AppLanguage } from '@/i18n';
import type { ThemePreference } from '@/lib/preferences-schema';
import { formatPhone } from '@/lib/phone';
import { updatePreferences, usePreferences } from '@/preferences/preferences';
import { useAuth, useSession } from '@/session/session-context';

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];
const LANGUAGES: { value: AppLanguage; label: string }[] = [
  // Language names are shown in their own language so anyone can find theirs.
  { value: 'en', label: 'English' },
  { value: 'om', label: 'Afaan Oromoo' },
];

export default function ProfileScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { info, workspace, capabilities } = useSession();
  const prefs = usePreferences();
  const { signOut } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const language: AppLanguage = i18n.language === 'om' ? 'om' : 'en';
  const initial = info.user.fullName.trim().charAt(0).toUpperCase();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const notificationRows = [
    { key: 'paymentConfirmed', label: t('profile.notify.paymentConfirmed') },
    { key: 'needsAttention', label: t('profile.notify.needsAttention') },
    { key: 'dailySummary', label: t('profile.notify.dailySummary') },
  ] as const;

  return (
    <ScreenContainer>
      <ThemedText type="title">{t('profile.title')}</ThemedText>

      <AppCard style={styles.identity}>
        <View style={[styles.avatar, { backgroundColor: theme.primaryLight }]}>
          <ThemedText type="title" themeColor="primary">
            {initial}
          </ThemedText>
        </View>
        <ThemedText type="subtitle">{info.user.fullName}</ThemedText>
        <ThemedText themeColor="textSecondary">{formatPhone(info.user.phone)}</ThemedText>
        <View style={[styles.chip, { backgroundColor: theme.primaryLight }]}>
          <ThemedText type="smallBold" themeColor="primary">
            {workspace.name} · {t(`roles.${workspace.role}`)}
          </ThemedText>
        </View>
      </AppCard>

      <View style={styles.section}>
        <SectionHeader title={t('profile.workspace')} />
        <AppCard padded={false}>
          <ListRow
            showDivider
            onPress={() => router.push('/workspaces')}
            accessibilityLabel={t('profile.switchWorkspace')}
            leading={<IconCircle name="swap-horizontal-outline" size={40} />}
            title={t('profile.switchWorkspace')}
            subtitle={`${workspace.name} · ${t(`workspaces.kind.${workspace.kind}`)}`}
            trailing={<Ionicons name="chevron-forward" size={20} color={theme.muted} />}
          />
          <ListRow
            onPress={() => router.push('/team')}
            accessibilityLabel={t('profile.team')}
            leading={<IconCircle name="people-outline" size={40} />}
            title={t('profile.team')}
            subtitle={
              capabilities.manageTeam ? t('profile.teamManage') : t('profile.teamView')
            }
            trailing={<Ionicons name="chevron-forward" size={20} color={theme.muted} />}
          />
        </AppCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.preferences')} />
        <AppCard style={styles.preferences}>
          <ChoiceChips
            label={t('profile.language')}
            options={LANGUAGES}
            value={language}
            onChange={(value) => void setAppLanguage(value)}
          />
          <ChoiceChips
            label={t('profile.theme')}
            options={THEMES.map((value) => ({
              value,
              label: t(`profile.themeOptions.${value}`),
            }))}
            value={prefs.theme}
            onChange={(value) => void updatePreferences({ theme: value })}
          />
        </AppCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.notifications')} />
        <AppCard padded={false}>
          {notificationRows.map((row, index) => (
            <ListRow
              key={row.key}
              showDivider={index < notificationRows.length - 1}
              title={row.label}
              trailing={
                <Switch
                  value={prefs.notifications[row.key]}
                  onValueChange={(value) =>
                    void updatePreferences({ notifications: { [row.key]: value } })
                  }
                  trackColor={{ false: theme.border, true: theme.primary }}
                  thumbColor={theme.backgroundElement}
                  accessibilityLabel={row.label}
                />
              }
            />
          ))}
        </AppCard>
        <ThemedText type="small" themeColor="textSecondary">
          {t('profile.notifyNote')}
        </ThemedText>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.security')} />
        <AppCard padded={false}>
          <ListRow
            showDivider
            onPress={() => router.push('/change-password')}
            accessibilityLabel={t('profile.changePassword')}
            leading={<IconCircle name="lock-closed-outline" size={40} />}
            title={t('profile.changePassword')}
            trailing={<Ionicons name="chevron-forward" size={20} color={theme.muted} />}
          />
          <ListRow
            leading={<IconCircle name="phone-portrait-outline" size={40} />}
            title={t('profile.activeSessions')}
            trailing={
              <View style={[styles.soon, { borderColor: theme.border }]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('common.comingSoon')}
                </ThemedText>
              </View>
            }
          />
        </AppCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.about')} />
        <AppCard style={styles.about}>
          <View style={styles.aboutRow}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('profile.version')}
            </ThemedText>
            <ThemedText type="smallBold">{version}</ThemedText>
          </View>
          <View style={styles.aboutRow}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('profile.dataMode')}
            </ThemedText>
            <View style={styles.aboutValue}>
              <ThemedText type="smallBold">{t('profile.dataModeValue')}</ThemedText>
              <TestBadge />
            </View>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('profile.aboutBody')}
          </ThemedText>
        </AppCard>
      </View>

      <AppButton
        title={t('auth.logout.button')}
        icon="log-out-outline"
        variant="danger"
        onPress={() => setConfirmLogout(true)}
      />

      <ConfirmationDialog
        visible={confirmLogout}
        title={t('auth.logout.confirmTitle')}
        message={t('auth.logout.confirmBody')}
        confirmLabel={t('auth.logout.confirm')}
        cancelLabel={t('common.cancel')}
        destructive
        loading={loggingOut}
        onConfirm={async () => {
          setLoggingOut(true);
          // The navigator returns to the sign-in screens once this finishes.
          await signOut();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  identity: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
  },
  section: {
    gap: Spacing.three,
  },
  preferences: {
    gap: Spacing.four,
  },
  soon: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  about: {
    gap: Spacing.three,
  },
  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.three,
  },
  aboutValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
__JOP_EOF__

write_file "src/app/_layout.tsx"
cat > "src/app/_layout.tsx" <<'__JOP_EOF__'
import '@/i18n';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { loadPreferences } from '@/preferences/preferences';
import { SessionProvider, useAuth } from '@/session/session-context';

/**
 * Which screens exist depends on where the person is:
 *  - signed out: only the sign-in screens
 *  - signed in, no workspace yet: only onboarding
 *  - signed in with a workspace: the app
 * A screen outside the current group cannot be opened, even by a link.
 */
function RootNavigator() {
  const theme = useTheme();
  const { status } = useAuth();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'needsWorkspace'}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'ready'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="providers" />
        <Stack.Screen name="receive/index" />
        <Stack.Screen name="receive/qr" />
        <Stack.Screen name="receive/new" />
        <Stack.Screen name="receive/[id]" />
        <Stack.Screen name="pay/index" />
        <Stack.Screen name="pay/confirm" />
        <Stack.Screen name="pay/status/[id]" />
        <Stack.Screen name="receipt/[id]" />
        <Stack.Screen name="transaction/[id]" />
        <Stack.Screen name="collections/index" />
        <Stack.Screen name="collections/new" />
        <Stack.Screen name="collections/[id]" />
        <Stack.Screen name="workspaces" />
        <Stack.Screen name="team" />
        <Stack.Screen name="change-password" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();

  // Applies the saved theme (system, light or dark) as soon as the app starts.
  useEffect(() => {
    void loadPreferences();
  }, []);

  return (
    <SessionProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <RootNavigator />
    </SessionProvider>
  );
}
__JOP_EOF__

write_file "src/app/(auth)/_layout.tsx"
cat > "src/app/(auth)/_layout.tsx" <<'__JOP_EOF__'
import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

// Always start on the welcome screen, whatever the file order is.
export const unstable_settings = { initialRouteName: 'welcome' };

export default function AuthLayout() {
  const theme = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    />
  );
}
__JOP_EOF__

write_file "src/app/(auth)/welcome.tsx"
cat > "src/app/(auth)/welcome.tsx" <<'__JOP_EOF__'
import WelcomeScreen from '@/features/auth/welcome-screen';

export default WelcomeScreen;
__JOP_EOF__

write_file "src/app/(auth)/login.tsx"
cat > "src/app/(auth)/login.tsx" <<'__JOP_EOF__'
import LoginScreen from '@/features/auth/login-screen';

export default LoginScreen;
__JOP_EOF__

write_file "src/app/(auth)/register.tsx"
cat > "src/app/(auth)/register.tsx" <<'__JOP_EOF__'
import RegisterScreen from '@/features/auth/register-screen';

export default RegisterScreen;
__JOP_EOF__

write_file "src/app/(auth)/verify.tsx"
cat > "src/app/(auth)/verify.tsx" <<'__JOP_EOF__'
import VerifyScreen from '@/features/auth/verify-screen';

export default VerifyScreen;
__JOP_EOF__

write_file "src/app/(auth)/forgot-password.tsx"
cat > "src/app/(auth)/forgot-password.tsx" <<'__JOP_EOF__'
import ForgotPasswordScreen from '@/features/auth/forgot-password-screen';

export default ForgotPasswordScreen;
__JOP_EOF__

write_file "src/app/(auth)/reset-password.tsx"
cat > "src/app/(auth)/reset-password.tsx" <<'__JOP_EOF__'
import ResetPasswordScreen from '@/features/auth/reset-password-screen';

export default ResetPasswordScreen;
__JOP_EOF__

write_file "src/app/onboarding.tsx"
cat > "src/app/onboarding.tsx" <<'__JOP_EOF__'
import OnboardingScreen from '@/features/auth/onboarding-screen';

export default OnboardingScreen;
__JOP_EOF__

write_file "src/app/change-password.tsx"
cat > "src/app/change-password.tsx" <<'__JOP_EOF__'
import ChangePasswordScreen from '@/features/auth/change-password-screen';

export default ChangePasswordScreen;
__JOP_EOF__

echo
echo "Done. A backup of your previous src/ is in .jop-backup-a2-auth/"
echo
echo "One new package is needed (secure storage for the login token):"
echo "  1) npx expo install expo-secure-store"
echo "  2) npx expo start --clear --tunnel ngrok"
echo "  3) In a second terminal: cd ~/jimma-open-pay/apps/mobile && npx tsc --noEmit"
