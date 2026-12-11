#!/usr/bin/env bash
# Jimma Open Pay, A2 part 2: Profile and settings, workspaces, team and roles.
# Run from ~/jimma-open-pay/apps/mobile :   bash apply-a2-profile.sh
# Your whole src/ folder is copied to .jop-backup-a2-profile/ before anything changes.
set -euo pipefail

if [ ! -f package.json ] || [ ! -f "src/features/collections/collections-screen.tsx" ]; then
  echo "Run this from apps/mobile, after the Collections step (apply-a2-collections.sh) has been applied." >&2
  exit 1
fi

if [ -d ".jop-backup-a2-profile" ]; then
  echo "Backup folder .jop-backup-a2-profile already exists. Remove or rename it, then run again." >&2
  exit 1
fi

mkdir -p .jop-backup-a2-profile
cp -r src .jop-backup-a2-profile/src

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
  activeWorkspaceId: string;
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
  direction: {
    received: 'Fudhatame',
    paid: 'Kaffalame',
  },
};
__JOP_EOF__

write_file "src/lib/permissions.ts"
cat > "src/lib/permissions.ts" <<'__JOP_EOF__'
import type { Capabilities, WorkspaceRole } from '@/types/domain';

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

write_file "src/lib/preferences-schema.ts"
cat > "src/lib/preferences-schema.ts" <<'__JOP_EOF__'
export type ThemePreference = 'system' | 'light' | 'dark';

export type NotificationPreferences = {
  paymentConfirmed: boolean;
  needsAttention: boolean;
  dailySummary: boolean;
};

export type Preferences = {
  theme: ThemePreference;
  notifications: NotificationPreferences;
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  notifications: {
    paymentConfirmed: true,
    needsAttention: true,
    dailySummary: false,
  },
};

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Turns whatever was stored on the phone into valid preferences.
 * Anything missing, misspelled or of the wrong type falls back to the default.
 */
export function sanitizePreferences(raw: unknown): Preferences {
  const input = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const notifications =
    typeof input.notifications === 'object' && input.notifications !== null
      ? (input.notifications as Record<string, unknown>)
      : {};
  const defaults = DEFAULT_PREFERENCES;

  const theme =
    input.theme === 'light' || input.theme === 'dark' || input.theme === 'system'
      ? input.theme
      : defaults.theme;

  return {
    theme,
    notifications: {
      paymentConfirmed: asBoolean(
        notifications.paymentConfirmed,
        defaults.notifications.paymentConfirmed,
      ),
      needsAttention: asBoolean(
        notifications.needsAttention,
        defaults.notifications.needsAttention,
      ),
      dailySummary: asBoolean(
        notifications.dailySummary,
        defaults.notifications.dailySummary,
      ),
    },
  };
}
__JOP_EOF__

write_file "src/preferences/preferences.ts"
cat > "src/preferences/preferences.ts" <<'__JOP_EOF__'
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import {
  DEFAULT_PREFERENCES,
  sanitizePreferences,
  type NotificationPreferences,
  type Preferences,
  type ThemePreference,
} from '@/lib/preferences-schema';

const STORAGE_KEY = 'jop.preferences';

let current: Preferences = DEFAULT_PREFERENCES;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function applyTheme(theme: ThemePreference): void {
  // null hands control back to the phone's own light or dark setting.
  Appearance.setColorScheme(theme === 'system' ? null : theme);
}

/** Reads saved preferences once at startup and applies the saved theme. */
export async function loadPreferences(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      current = sanitizePreferences(JSON.parse(raw));
    }
  } catch {
    // Corrupt or unreadable storage falls back to the defaults.
  }
  applyTheme(current.theme);
  emit();
}

export async function updatePreferences(patch: {
  theme?: ThemePreference;
  notifications?: Partial<NotificationPreferences>;
}): Promise<void> {
  current = {
    theme: patch.theme ?? current.theme,
    notifications: { ...current.notifications, ...patch.notifications },
  };
  applyTheme(current.theme);
  emit();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // The change still applies for this session even if saving failed.
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, () => current, () => current);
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
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ErrorState, LoadingIndicator } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { services } from '@/services';
import type { Capabilities, SessionInfo, Workspace } from '@/types/domain';

type SessionValue = {
  info: SessionInfo;
  /** The workspace the person is working in right now. */
  workspace: Workspace;
  /** What the person may do in it. The server repeats every check. */
  capabilities: Capabilities;
  switchWorkspace: (workspaceId: string) => Promise<void>;
};

type SessionState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; info: SessionInfo };

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Holds who is signed in, their workspaces and their permissions. Screens read
 * it with useSession(). The sign-in and sign-out flows will extend it later.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      setState({ status: 'ready', info: await services.session.getSession() });
    } catch {
      setState({ status: 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const switchWorkspace = useCallback(async (workspaceId: string) => {
    const info = await services.session.switchWorkspace(workspaceId);
    setState({ status: 'ready', info });
  }, []);

  const value = useMemo<SessionValue | null>(() => {
    if (state.status !== 'ready') {
      return null;
    }
    const { info } = state;
    const workspace =
      info.workspaces.find((w) => w.id === info.activeWorkspaceId) ??
      (info.workspaces[0] as Workspace);
    return { info, workspace, capabilities: info.capabilities, switchWorkspace };
  }, [state, switchWorkspace]);

  if (value === null) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {state.status === 'error' ? (
          <ErrorState
            title={t('home.errorTitle')}
            description={t('home.errorBody')}
            retryLabel={t('common.retry')}
            onRetry={load}
          />
        ) : (
          <LoadingIndicator label={t('common.loading')} />
        )}
      </View>
    );
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (value === null) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return value;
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

export interface SessionService {
  getSession(): Promise<SessionInfo>;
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

write_file "src/services/mock/data.ts"
cat > "src/services/mock/data.ts" <<'__JOP_EOF__'
import type {
  PaymentStatus,
  ProviderConnection,
  Transaction,
  UserProfile,
} from '@/types/domain';

// Everything in this file is simulated. It is never real money.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const mockUser: UserProfile = {
  id: 'user-demo',
  fullName: 'Demo User',
  phone: '+251911000000',
};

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
import type { TeamMember, Workspace } from '@/types/domain';

/**
 * The simulated person belongs to several workspaces, each with its own role.
 * Switching workspace changes which data and which permissions apply.
 */
export const MAIN_WORKSPACE_ID = 'workspace-cafeteria';

export const WORKSPACES: Workspace[] = [
  { id: MAIN_WORKSPACE_ID, name: 'Demo Cafeteria', kind: 'business', role: 'owner' },
  { id: 'workspace-iqub', name: 'Neighborhood Iqub', kind: 'business', role: 'collector' },
  { id: 'workspace-shop', name: 'Partner Shop', kind: 'business', role: 'cashier' },
  { id: 'workspace-personal', name: 'My personal account', kind: 'personal', role: 'owner' },
];

/** Other people in each workspace. The signed-in person is added separately. */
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

let activeId = MAIN_WORKSPACE_ID;

export function activeWorkspaceId(): string {
  return activeId;
}

export function activeWorkspace(): Workspace {
  return WORKSPACES.find((w) => w.id === activeId) ?? (WORKSPACES[0] as Workspace);
}

export function setActiveWorkspace(id: string): void {
  if (!WORKSPACES.some((w) => w.id === id)) {
    throw new Error('not_found');
  }
  activeId = id;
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

import { buildMockTransactions, mockProviders, mockUser } from './data';
import {
  MAIN_WORKSPACE_ID,
  OTHER_MEMBERS,
  WORKSPACES,
  activeWorkspaceId,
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
        name: mockUser.fullName,
        phone: mockUser.phone,
        // The role shown for "you" is read from the workspace, never stored here.
        role: WORKSPACES.find((w) => w.id === workspaceId)?.role ?? 'viewer',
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

import { mockUser } from './data';
import { delay } from './helpers';
import { store } from './store';
import { activeWorkspace } from './workspaces';

export const mockHomeService: HomeService = {
  async getSession() {
    await delay(400);
    return { user: mockUser, workspace: { ...activeWorkspace() } };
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
import { capabilitiesFor } from '@/lib/permissions';
import type { SessionService } from '@/services/types';
import type { SessionInfo } from '@/types/domain';

import { mockUser } from './data';
import { delay } from './helpers';
import {
  WORKSPACES,
  activeWorkspace,
  activeWorkspaceId,
  setActiveWorkspace,
} from './workspaces';

function snapshot(): SessionInfo {
  return {
    user: mockUser,
    workspaces: WORKSPACES.map((w) => ({ ...w })),
    activeWorkspaceId: activeWorkspaceId(),
    capabilities: capabilitiesFor(activeWorkspace().role),
  };
}

export const mockSessionService: SessionService = {
  async getSession() {
    await delay(150);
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
import { activeWorkspace } from './workspaces';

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
  return member.isYou ? { ...member, role: actorRole() } : member;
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

write_file "src/features/home/use-home-data.ts"
cat > "src/features/home/use-home-data.ts" <<'__JOP_EOF__'
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import { useSession } from '@/session/session-context';
import type {
  DailyTotal,
  HomeSummary,
  ProviderConnection,
  Transaction,
  UserProfile,
  Workspace,
} from '@/types/domain';

export type HomeData = {
  user: UserProfile;
  workspace: Workspace;
  summary: HomeSummary;
  recent: Transaction[];
  weekly: DailyTotal[];
  providers: ProviderConnection[];
  unreadCount: number;
};

export type HomeState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: HomeData };

type LoadMode = 'initial' | 'refresh' | 'silent';

const RECENT_LIMIT = 5;

export function useHomeData() {
  const [state, setState] = useState<HomeState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const hasData = useRef(false);
  const { workspace } = useSession();
  const lastWorkspaceId = useRef(workspace.id);

  const load = useCallback(async (mode: LoadMode) => {
    if (mode === 'refresh') {
      setRefreshing(true);
    } else if (mode === 'initial') {
      setState({ status: 'loading' });
    }

    try {
      const { user, workspace } = await services.home.getSession();
      const [summary, recent, weekly, providers, unreadCount] =
        await Promise.all([
          services.home.getSummary(workspace.id),
          services.home.getRecentTransactions(workspace.id, RECENT_LIMIT),
          services.home.getWeeklyTotals(workspace.id),
          services.home.getProviders(workspace.id),
          services.home.getUnreadNotificationCount(),
        ]);

      if (mounted.current) {
        hasData.current = true;
        setState({
          status: 'ready',
          data: { user, workspace, summary, recent, weekly, providers, unreadCount },
        });
      }
    } catch {
      // A failed silent refresh keeps showing the data we already have.
      if (mounted.current && mode !== 'silent') {
        setState({ status: 'error' });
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

  // Runs when the screen first appears and every time it regains focus, so
  // changes made on other screens (for example connecting a provider) show up.
  useFocusEffect(
    useCallback(() => {
      // A different workspace means different data: start over with a spinner.
      const switched = lastWorkspaceId.current !== workspace.id;
      lastWorkspaceId.current = workspace.id;
      void load(hasData.current && !switched ? 'silent' : 'initial');
    }, [load, workspace.id]),
  );

  return {
    state,
    refreshing,
    reload: () => load('initial'),
    refresh: () => load('refresh'),
  };
}
__JOP_EOF__

write_file "src/features/home/home-header.tsx"
cat > "src/features/home/home-header.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type HomeHeaderProps = {
  name: string;
  workspaceName: string;
  workspaceKind: 'personal' | 'business';
  unreadCount: number;
  onPressNotifications?: () => void;
};

export function HomeHeader({
  name,
  workspaceName,
  workspaceKind,
  unreadCount,
  onPressNotifications,
}: HomeHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const initial = name.trim().charAt(0).toUpperCase();

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <View style={[styles.avatar, { backgroundColor: theme.primaryLight }]}>
          <ThemedText type="subtitle" themeColor="primary">
            {initial}
          </ThemedText>
        </View>

        <View style={styles.greeting}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('home.greeting')}
          </ThemedText>
          <ThemedText type="subtitle" numberOfLines={1}>
            {name}
          </ThemedText>
        </View>

        <Pressable
          onPress={onPressNotifications}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('home.notifications')}
          style={[
            styles.bell,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}
        >
          <Ionicons name="notifications-outline" size={22} color={theme.text} />
          {unreadCount > 0 ? (
            <View
              style={[
                styles.dot,
                { backgroundColor: theme.danger, borderColor: theme.backgroundElement },
              ]}
            />
          ) : null}
        </Pressable>
      </View>

      <View
        style={[styles.chip, { backgroundColor: theme.primaryLight }]}
        accessible
        accessibilityLabel={workspaceName}
      >
        <Ionicons
          name={workspaceKind === 'personal' ? 'person-outline' : 'storefront-outline'}
          size={16}
          color={theme.primary}
        />
        <ThemedText type="smallBold" themeColor="primary" numberOfLines={1}>
          {workspaceName}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: {
    flex: 1,
  },
  bell: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 10,
    height: 10,
    borderRadius: Radius.pill,
    borderWidth: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.two,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three - Spacing.one,
    paddingVertical: Spacing.one + Spacing.half,
  },
});
__JOP_EOF__

write_file "src/features/home/quick-actions.tsx"
cat > "src/features/home/quick-actions.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type QuickActionKey = 'pay' | 'receive' | 'request' | 'collections';

const ACTIONS: { key: QuickActionKey; icon: IconName }[] = [
  { key: 'pay', icon: 'scan-outline' },
  { key: 'receive', icon: 'qr-code-outline' },
  { key: 'request', icon: 'document-text-outline' },
  { key: 'collections', icon: 'people-outline' },
];

export type QuickActionsProps = {
  onPress: (key: QuickActionKey) => void;
  /** Actions the person's role cannot use are left out. */
  hidden?: QuickActionKey[];
};

export function QuickActions({ onPress, hidden = [] }: QuickActionsProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View style={styles.row}>
      {ACTIONS.filter(({ key }) => !hidden.includes(key)).map(({ key, icon }) => (
        <Pressable
          key={key}
          onPress={() => onPress(key)}
          accessibilityRole="button"
          accessibilityLabel={t(`home.${key}`)}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <View style={[styles.circle, { backgroundColor: theme.primaryLight }]}>
            <Ionicons name={icon} size={26} color={theme.primary} />
          </View>
          <ThemedText type="smallBold" style={styles.label} numberOfLines={2}>
            {t(`home.${key}`)}
          </ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.two,
  },
  circle: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.75,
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
import { useSession } from '@/session/session-context';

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
  const { capabilities } = useSession();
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
        workspaceKind={workspace.kind}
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
        <QuickActions
          onPress={handleQuickAction}
          hidden={[
            ...(capabilities.createRequests ? [] : (['request'] as QuickActionKey[])),
            ...(capabilities.viewCollections ? [] : (['collections'] as QuickActionKey[])),
          ]}
        />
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
import { useSession } from '@/session/session-context';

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
  const { capabilities } = useSession();

  // Entries the person's role cannot use are not shown at all.
  const items = ITEMS.filter(
    (item) =>
      (item.key !== 'request' || capabilities.createRequests) &&
      (item.key !== 'collections' || capabilities.viewCollections),
  );

  return (
    <ScreenContainer>
      <View style={styles.heading}>
        <ThemedText type="title">{t('payments.title')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('payments.subtitle')}</ThemedText>
      </View>

      <TestBanner />

      <AppCard padded={false}>
        {items.map((item, index) => {
          const route = item.route;

          return (
            <ListRow
              key={item.key}
              showDivider={index < items.length - 1}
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

write_file "src/features/activity/use-activity.ts"
cat > "src/features/activity/use-activity.ts" <<'__JOP_EOF__'
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import { useSession } from '@/session/session-context';
import type { Transaction } from '@/types/domain';

export type ActivityState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; transactions: Transaction[] };

type LoadMode = 'initial' | 'refresh' | 'silent';

export function useActivity() {
  const [state, setState] = useState<ActivityState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const hasData = useRef(false);
  const { workspace } = useSession();
  const lastWorkspaceId = useRef(workspace.id);

  const load = useCallback(async (mode: LoadMode) => {
    if (mode === 'refresh') {
      setRefreshing(true);
    } else if (mode === 'initial') {
      setState({ status: 'loading' });
    }
    try {
      const transactions = await services.activity.listTransactions();
      if (mounted.current) {
        hasData.current = true;
        setState({ status: 'ready', transactions });
      }
    } catch {
      if (mounted.current && mode !== 'silent') {
        setState({ status: 'error' });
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

  // Reloads quietly whenever the tab regains focus, so a payment made on
  // another screen shows up without any manual refresh.
  useFocusEffect(
    useCallback(() => {
      // A different workspace means different data: start over with a spinner.
      const switched = lastWorkspaceId.current !== workspace.id;
      lastWorkspaceId.current = workspace.id;
      void load(hasData.current && !switched ? 'silent' : 'initial');
    }, [load, workspace.id]),
  );

  return {
    state,
    refreshing,
    reload: () => load('initial'),
    refresh: () => load('refresh'),
  };
}
__JOP_EOF__

write_file "src/features/profile/profile-screen.tsx"
cat > "src/features/profile/profile-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  ChoiceChips,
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
import { useSession } from '@/session/session-context';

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
          {(['changePassword', 'activeSessions'] as const).map((key, index) => (
            <ListRow
              key={key}
              showDivider={index === 0}
              leading={<IconCircle name="lock-closed-outline" size={40} />}
              title={t(`profile.${key}`)}
              trailing={
                <View style={[styles.soon, { borderColor: theme.border }]}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {t('common.comingSoon')}
                  </ThemedText>
                </View>
              }
            />
          ))}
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

write_file "src/features/workspaces/workspaces-screen.tsx"
cat > "src/features/workspaces/workspaces-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  AppHeader,
  IconCircle,
  ListRow,
  ScreenContainer,
} from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/session/session-context';

export default function WorkspacesScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { info, workspace, switchWorkspace } = useSession();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function choose(workspaceId: string) {
    if (workspaceId === workspace.id) {
      router.back();
      return;
    }
    setBusyId(workspaceId);
    setFailed(false);
    try {
      await switchWorkspace(workspaceId);
      // Leave the stack and land on Home, which reloads for the new workspace.
      router.dismissAll();
      router.navigate('/');
    } catch {
      setFailed(true);
      setBusyId(null);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('workspaces.title')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <ThemedText themeColor="textSecondary">{t('workspaces.hint')}</ThemedText>

      {failed ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {t('workspaces.switchError')}
        </ThemedText>
      ) : null}

      <AppCard padded={false}>
        {info.workspaces.map((item, index) => {
          const isCurrent = item.id === workspace.id;
          return (
            <ListRow
              key={item.id}
              showDivider={index < info.workspaces.length - 1}
              onPress={busyId === null ? () => void choose(item.id) : undefined}
              accessibilityLabel={`${item.name}, ${t(`roles.${item.role}`)}`}
              leading={
                <IconCircle
                  name={item.kind === 'personal' ? 'person-outline' : 'storefront-outline'}
                  size={44}
                />
              }
              title={item.name}
              subtitle={`${t(`workspaces.kind.${item.kind}`)} · ${t(`roles.${item.role}`)}`}
              trailing={
                busyId === item.id ? (
                  <ActivityIndicator color={theme.primary} />
                ) : (
                  <Ionicons
                    name={isCurrent ? 'radio-button-on' : 'radio-button-off'}
                    size={24}
                    color={isCurrent ? theme.primary : theme.muted}
                  />
                )
              }
            />
          );
        })}
      </AppCard>
    </ScreenContainer>
  );
}
__JOP_EOF__

write_file "src/features/team/use-team.ts"
cat > "src/features/team/use-team.ts" <<'__JOP_EOF__'
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { TeamOverview, WorkspaceRole } from '@/types/domain';

export type TeamState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; overview: TeamOverview };

export function useTeam() {
  const [state, setState] = useState<TeamState>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(async (mode: 'initial' | 'silent') => {
    if (mode === 'initial') {
      setState({ status: 'loading' });
    }
    try {
      const overview = await services.team.list();
      if (mounted.current) {
        hasData.current = true;
        setState({ status: 'ready', overview });
      }
    } catch (error) {
      if (mounted.current && mode === 'initial') {
        setState({
          status: 'error',
          code: error instanceof Error ? error.message : 'failed',
        });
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
    busy,
    errorCode,
    reload: () => load('initial'),
    invite: (name: string, phone: string, role: WorkspaceRole) =>
      run(() => services.team.invite({ name, phone, role })),
    changeRole: (memberId: string, role: WorkspaceRole) =>
      run(() => services.team.changeRole(memberId, role)),
    remove: (memberId: string) => run(() => services.team.remove(memberId)),
  };
}
__JOP_EOF__

write_file "src/features/team/role-dialog.tsx"
cat > "src/features/team/role-dialog.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, ListRow } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { TeamMember, WorkspaceRole } from '@/types/domain';

export type RoleDialogProps = {
  /** The member being edited, or null to hide the dialog. */
  member: TeamMember | null;
  /** Roles the signed-in person may give. */
  roles: WorkspaceRole[];
  busy: boolean;
  onPick: (role: WorkspaceRole) => void;
  onRemove: () => void;
  onCancel: () => void;
};

export function RoleDialog({
  member,
  roles,
  busy,
  onPick,
  onRemove,
  onCancel,
}: RoleDialogProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <Modal
      visible={member !== null}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable
        style={styles.overlay}
        onPress={busy ? undefined : onCancel}
        accessibilityLabel={t('common.cancel')}
      >
        <Pressable
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}
        >
          <ThemedText type="subtitle">
            {t('team.changeRoleTitle', { name: member?.name ?? '' })}
          </ThemedText>

          <View>
            {roles.map((role, index) => {
              const selected = member?.role === role;
              return (
                <ListRow
                  key={role}
                  showDivider={index < roles.length - 1}
                  onPress={busy || selected ? undefined : () => onPick(role)}
                  accessibilityLabel={t(`roles.${role}`)}
                  title={t(`roles.${role}`)}
                  subtitle={t(`team.roleHint.${role}`)}
                  trailing={
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={24}
                      color={selected ? theme.primary : theme.muted}
                    />
                  }
                />
              );
            })}
          </View>

          <AppButton
            title={t('team.removeMember')}
            variant="danger"
            disabled={busy}
            onPress={onRemove}
          />
          <AppButton
            title={t('common.cancel')}
            variant="ghost"
            disabled={busy}
            onPress={onCancel}
          />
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
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.three,
  },
});
__JOP_EOF__

write_file "src/features/team/team-screen.tsx"
cat > "src/features/team/team-screen.tsx" <<'__JOP_EOF__'
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  AppInput,
  ChoiceChips,
  ConfirmationDialog,
  ErrorState,
  IconCircle,
  ListRow,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { canModifyMember } from '@/lib/permissions';
import { formatPhone } from '@/lib/phone';
import type { TeamMember, WorkspaceRole } from '@/types/domain';

import { RoleDialog } from './role-dialog';
import { useTeam } from './use-team';

export default function TeamScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const ctrl = useTeam();
  const { state } = ctrl;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole | null>(null);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const header = (
    <AppHeader
      title={t('team.title')}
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
          description={t(`team.errors.${state.code}`, { defaultValue: t('team.errors.failed') })}
          retryLabel={t('common.retry')}
          onRetry={ctrl.reload}
        />
      </ScreenContainer>
    );
  }

  const { members, myRole, canManage, assignableRoles } = state.overview;
  const roleForInvite: WorkspaceRole | null = inviteRole ?? assignableRoles[0] ?? null;

  async function handleInvite() {
    if (roleForInvite === null) {
      return;
    }
    const ok = await ctrl.invite(name, phone, roleForInvite);
    if (ok) {
      setName('');
      setPhone('');
    }
  }

  async function handlePick(role: WorkspaceRole) {
    const target = editing;
    if (target) {
      const ok = await ctrl.changeRole(target.id, role);
      if (ok) {
        setEditing(null);
      }
    }
  }

  async function handleRemove() {
    const target = editing;
    setConfirmRemove(false);
    if (target) {
      const ok = await ctrl.remove(target.id);
      if (ok) {
        setEditing(null);
      }
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <AppCard style={styles.summary}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('team.yourRole')}
        </ThemedText>
        <ThemedText type="subtitle">{t(`roles.${myRole}`)}</ThemedText>
        {!canManage ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('team.readOnly')}
          </ThemedText>
        ) : null}
      </AppCard>

      {ctrl.errorCode ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {t(`team.errors.${ctrl.errorCode}`, { defaultValue: t('team.errors.failed') })}
        </ThemedText>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={t('team.members')} />
        <AppCard padded={false}>
          {members.map((member, index) => {
            const editable = canManage && canModifyMember(myRole, member.role) && !member.isYou;
            return (
              <ListRow
                key={member.id}
                showDivider={index < members.length - 1}
                onPress={editable ? () => setEditing(member) : undefined}
                accessibilityLabel={`${member.name}, ${t(`roles.${member.role}`)}`}
                leading={<IconCircle name="person-outline" size={40} />}
                title={member.isYou ? `${member.name} (${t('team.you')})` : member.name}
                subtitle={`${formatPhone(member.phone)}${
                  member.status === 'invited' ? ` · ${t('team.invited')}` : ''
                }`}
                trailing={
                  <ThemedText type="smallBold" themeColor="primary">
                    {t(`roles.${member.role}`)}
                  </ThemedText>
                }
              />
            );
          })}
        </AppCard>
        {canManage ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('team.tapToEdit')}
          </ThemedText>
        ) : null}
      </View>

      {canManage && roleForInvite !== null ? (
        <View style={styles.section}>
          <SectionHeader title={t('team.invite')} />
          <AppCard style={styles.form}>
            <AppInput
              label={t('team.name')}
              value={name}
              onChangeText={setName}
            />
            <AppInput
              label={t('team.phone')}
              placeholder="09XXXXXXXX"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
            <ChoiceChips
              label={t('team.role')}
              options={assignableRoles.map((role) => ({
                value: role,
                label: t(`roles.${role}`),
              }))}
              value={roleForInvite}
              onChange={setInviteRole}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {t(`team.roleHint.${roleForInvite}`)}
            </ThemedText>
            <AppButton
              title={t('team.send')}
              loading={ctrl.busy && !editing}
              disabled={name.trim() === '' || phone.trim() === ''}
              onPress={handleInvite}
            />
          </AppCard>
        </View>
      ) : null}

      <RoleDialog
        member={confirmRemove ? null : editing}
        roles={assignableRoles}
        busy={ctrl.busy}
        onPick={handlePick}
        onRemove={() => setConfirmRemove(true)}
        onCancel={() => setEditing(null)}
      />

      <ConfirmationDialog
        visible={confirmRemove}
        title={t('team.removeConfirmTitle', { name: editing?.name ?? '' })}
        message={t('team.removeConfirmBody')}
        confirmLabel={t('team.removeMember')}
        cancelLabel={t('common.cancel')}
        destructive
        loading={ctrl.busy}
        onConfirm={handleRemove}
        onCancel={() => setConfirmRemove(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: Spacing.one,
  },
  section: {
    gap: Spacing.three,
  },
  form: {
    gap: Spacing.three,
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
import { SessionProvider } from '@/session/session-context';

/**
 * Root navigator. The four tabs live inside the "(tabs)" group; every other
 * screen opens on top of them with a back button. Group names are not part of
 * the URL, so "/payments" and "/activity" keep working.
 */
export default function RootLayout() {
  const theme = useTheme();
  const scheme = useColorScheme();

  // Applies the saved theme (system, light or dark) as soon as the app starts.
  useEffect(() => {
    void loadPreferences();
  }, []);

  return (
    <SessionProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      />
    </SessionProvider>
  );
}
__JOP_EOF__

write_file "src/app/(tabs)/profile.tsx"
cat > "src/app/(tabs)/profile.tsx" <<'__JOP_EOF__'
import ProfileScreen from '@/features/profile/profile-screen';

export default ProfileScreen;
__JOP_EOF__

write_file "src/app/workspaces.tsx"
cat > "src/app/workspaces.tsx" <<'__JOP_EOF__'
import WorkspacesScreen from '@/features/workspaces/workspaces-screen';

export default WorkspacesScreen;
__JOP_EOF__

write_file "src/app/team.tsx"
cat > "src/app/team.tsx" <<'__JOP_EOF__'
import TeamScreen from '@/features/team/team-screen';

export default TeamScreen;
__JOP_EOF__

echo
echo "Done. A backup of your previous src/ is in .jop-backup-a2-profile/"
echo
echo "No new packages are needed (expo-constants, expo-status-bar and AsyncStorage are already installed). Next:"
echo "  1) npx expo start --clear --tunnel ngrok"
echo "  2) In a second terminal: cd ~/jimma-open-pay/apps/mobile && npx tsc --noEmit"
