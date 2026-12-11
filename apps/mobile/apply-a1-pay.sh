#!/usr/bin/env bash
# Jimma Open Pay, A1 part 2: Pay (scan, confirm, verify, receipt).
# Run from ~/jimma-open-pay/apps/mobile :   bash apply-a1-pay.sh
# Your whole src/ folder is copied to .jop-backup-a1-pay/ before anything changes.
set -euo pipefail

if [ ! -f package.json ] || [ ! -f "src/app/receive/index.tsx" ]; then
  echo "Run this from apps/mobile, after the Receive step (apply-a1-receive.sh) has been applied." >&2
  exit 1
fi

if [ -d ".jop-backup-a1-pay" ]; then
  echo "Backup folder .jop-backup-a1-pay already exists. Remove or rename it, then run again." >&2
  exit 1
fi

mkdir -p .jop-backup-a1-pay
cp -r src .jop-backup-a1-pay/src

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
__JOP_EOF__

write_file "src/lib/idempotency.ts"
cat > "src/lib/idempotency.ts" <<'__JOP_EOF__'
/**
 * Creates a key that identifies one payment on the server. Sending the same
 * key again returns the same payment instead of charging twice. The real app
 * will use a proper UUID generator (expo-crypto); this is enough for the mock.
 */
export function newIdempotencyKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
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
  DailyTotal,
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

export interface AppServices {
  home: HomeService;
  providers: ProvidersService;
  receive: ReceiveService;
  pay: PayService;
  testTools: TestToolsService;
}
__JOP_EOF__

write_file "src/services/index.ts"
cat > "src/services/index.ts" <<'__JOP_EOF__'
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
  providers: mockProvidersService,
  receive: mockReceiveService,
  pay: mockPayService,
  testTools: mockTestTools,
};
__JOP_EOF__

write_file "src/services/mock/store.ts"
cat > "src/services/mock/store.ts" <<'__JOP_EOF__'
import type {
  PaymentAttempt,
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
  /** Provider events already applied. Repeats are ignored (webhook dedupe). */
  processedEvents: Set<string>;
  /** Demo requests that have been paid. A fixed request is paid only once. */
  demoPaid: Set<string>;
  demoRequestExpiresAt: string;
  staticQrToken: string;
  staticQrActive: boolean;
  counters: { request: number; transaction: number; attempt: number };
} = {
  providers: [...mockProviders],
  transactions: buildMockTransactions(),
  requests: [],
  attempts: [],
  processedEvents: new Set<string>(),
  demoPaid: new Set<string>(),
  demoRequestExpiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
  staticQrToken: 'rcv_demo4f8k2m9x1a7q',
  staticQrActive: true,
  counters: { request: 0, transaction: 12, attempt: 0 },
};

export type { RawRequest };
__JOP_EOF__

write_file "src/services/mock/home-service.ts"
cat > "src/services/mock/home-service.ts" <<'__JOP_EOF__'
import { isSameDay, startOfDay } from '@/lib/time';
import type { HomeService } from '@/services/types';
import type { DailyTotal, HomeSummary } from '@/types/domain';

import { mockUser, mockWorkspace } from './data';
import { delay } from './helpers';
import { store } from './store';

export const mockHomeService: HomeService = {
  async getSession() {
    await delay(400);
    return { user: mockUser, workspace: mockWorkspace };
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

write_file "src/services/mock/demo-receivers.ts"
cat > "src/services/mock/demo-receivers.ts" <<'__JOP_EOF__'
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
import { delay } from './helpers';
import { store, type RawAttempt } from './store';

type Outcome = {
  status: PaymentAttempt['status'];
  pendingReason: PendingReason | null;
};

/**
 * Finds what a scanned code points to, or throws an error code.
 * The app never decides this: it only displays the result.
 */
function findTarget(link: ParsedPaymentLink): PayTarget {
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
      providerReference: `MOCK-${suffix.padStart(8, '0')}`,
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
  { key: 'collections', icon: 'people-outline' },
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

  // Collections is built in a later step and opens the Payments tab for now.
  const QUICK_ROUTES: Record<QuickActionKey, Href> = {
    pay: '/pay',
    receive: '/receive',
    request: '/receive/new',
    collections: '/payments',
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
          onPress={() => router.push('/activity')}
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

write_file "src/features/receive/request-detail-screen.tsx"
cat > "src/features/receive/request-detail-screen.tsx" <<'__JOP_EOF__'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  ConfirmationDialog,
  CurrencyText,
  ErrorState,
  LoadingIndicator,
  QrCode,
  ScreenContainer,
  StatusBadge,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useCountdown } from '@/hooks/use-countdown';
import { formatMoney } from '@/lib/money';
import { buildRequestLink } from '@/lib/payment-links';
import { formatRemaining } from '@/lib/time';

import { requestBadge } from './request-status';
import { ShareActions } from './share-actions';
import { useRequest } from './use-request';

export default function RequestDetailScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, busy, errorCode, reload, refreshSilently, cancel, simulatePayment } =
    useRequest(id);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Hooks must run on every render, so the countdown is set up before any early return.
  const pendingExpiry =
    state.status === 'ready' && state.data.status === 'pending'
      ? state.data.expiresAt
      : null;
  const { remainingMs } = useCountdown(pendingExpiry, refreshSilently);

  const header = (
    <AppHeader
      title={t('receive.requestTitle')}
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
          description={t('receive.errors.loadFailed')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const request = state.data;
  const badge = requestBadge(request.status);
  const isPending = request.status === 'pending';
  const link = buildRequestLink(request.token);

  const note =
    request.status === 'paid'
      ? t('receive.paidNote')
      : request.status === 'expired'
        ? t('receive.expiredNote')
        : request.status === 'cancelled'
          ? t('receive.cancelledNote')
          : null;

  const errorText =
    errorCode === null
      ? null
      : errorCode === 'forbidden'
        ? t('receive.errors.forbidden')
        : t('receive.errors.failed');

  async function handleCancel() {
    await cancel();
    setConfirmCancel(false);
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <TestBanner />

      <AppCard style={styles.card}>
        <View style={styles.badges}>
          <StatusBadge
            status={badge.status}
            label={badge.labelKey ? t(badge.labelKey) : undefined}
          />
          {request.isTest ? <TestBadge /> : null}
        </View>

        <CurrencyText
          type="amount"
          amountMinor={request.amountMinor}
          currency={request.currency}
          style={styles.center}
        />

        {request.description ? (
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {request.description}
          </ThemedText>
        ) : null}

        {isPending ? (
          <>
            <QrCode value={link} label={t('receive.requestTitle')} />
            {remainingMs !== null ? (
              <ThemedText type="smallBold" themeColor="warningText" style={styles.center}>
                {t('receive.expiresIn')} {formatRemaining(remainingMs)}
              </ThemedText>
            ) : null}
          </>
        ) : note ? (
          <ThemedText type="smallBold" style={styles.center}>
            {note}
          </ThemedText>
        ) : null}

        <View style={styles.details}>
          <InfoRow label={t('receive.reference')} value={request.reference} />
          {request.orderReference ? (
            <InfoRow label={t('receive.orderNumber')} value={request.orderReference} />
          ) : null}
        </View>
      </AppCard>

      {isPending ? (
        <>
          <ShareActions
            link={link}
            message={t('receive.shareRequest', {
              amount: formatMoney(request.amountMinor, request.currency),
            })}
          />
          <AppButton
            title={t('receive.cancelRequest')}
            variant="danger"
            disabled={busy !== null}
            onPress={() => setConfirmCancel(true)}
          />
        </>
      ) : null}

      {request.status === 'paid' && request.transactionId ? (
        <AppButton
          title={t('receipt.view')}
          icon="receipt-outline"
          onPress={() =>
            router.push({
              pathname: '/receipt/[id]',
              params: { id: request.transactionId ?? '' },
            })
          }
        />
      ) : null}

      {errorText ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {errorText}
        </ThemedText>
      ) : null}

      {isPending && request.isTest ? (
        <AppCard style={styles.testCard}>
          <View style={styles.badges}>
            <ThemedText type="smallBold">{t('receive.testToolsTitle')}</ThemedText>
            <TestBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('receive.testToolsBody')}
          </ThemedText>
          <AppButton
            title={t('receive.simulate')}
            variant="secondary"
            loading={busy === 'simulate'}
            disabled={busy !== null}
            onPress={simulatePayment}
          />
        </AppCard>
      ) : null}

      <ConfirmationDialog
        visible={confirmCancel}
        title={t('receive.cancelConfirmTitle')}
        message={t('receive.cancelConfirmBody')}
        confirmLabel={t('receive.cancelRequest')}
        cancelLabel={t('receive.keepRequest')}
        destructive
        loading={busy === 'cancel'}
        onConfirm={handleCancel}
        onCancel={() => setConfirmCancel(false)}
      />
    </ScreenContainer>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" selectable>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
  details: {
    gap: Spacing.two,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  testCard: {
    gap: Spacing.two,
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

  function openTarget(kind: 'receiver' | 'request', token: string) {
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

write_file "src/features/pay/use-pay-target.ts"
cat > "src/features/pay/use-pay-target.ts" <<'__JOP_EOF__'
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { PayTarget } from '@/types/domain';

export type PayTargetState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; target: PayTarget };

/** Asks the server what a scanned code points to, every time the screen opens. */
export function usePayTarget(kind: 'receiver' | 'request', token: string) {
  const [state, setState] = useState<PayTargetState>({ status: 'loading' });
  const mounted = useRef(true);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const target = await services.pay.resolveLink({
        type: kind,
        token,
      });
      if (mounted.current) {
        setState({ status: 'ready', target });
      }
    } catch (error) {
      if (mounted.current) {
        setState({
          status: 'error',
          code: error instanceof Error ? error.message : 'failed',
        });
      }
    }
  }, [kind, token]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  return { state, reload: load };
}
__JOP_EOF__

write_file "src/features/pay/confirm-screen.tsx"
cat > "src/features/pay/confirm-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  AppInput,
  ChoiceChips,
  CurrencyText,
  EmptyState,
  IconCircle,
  ListRow,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useCountdown } from '@/hooks/use-countdown';
import { useTheme } from '@/hooks/use-theme';
import { newIdempotencyKey } from '@/lib/idempotency';
import { MAX_PAYMENT_MINOR } from '@/lib/limits';
import { formatMoney, parseAmountToMinor } from '@/lib/money';
import { formatRemaining } from '@/lib/time';
import { services } from '@/services';
import type { PaymentScenario } from '@/types/domain';

import { usePayTarget } from './use-pay-target';

const SCENARIOS: PaymentScenario[] = [
  'success',
  'delayed',
  'failed',
  'timeout',
  'duplicate',
];

export default function ConfirmScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { kind, token } = useLocalSearchParams<{
    kind: 'receiver' | 'request';
    token: string;
  }>();
  const { state } = usePayTarget(kind, token);

  const [amountText, setAmountText] = useState('');
  const [providerId, setProviderId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<PaymentScenario>('success');
  const [amountError, setAmountError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  // One key per payment. It changes whenever the payment's details change, so
  // a retry of the SAME payment is safe but an edited payment is a new one.
  const idempotencyKey = useRef(newIdempotencyKey());
  function touch() {
    idempotencyKey.current = newIdempotencyKey();
    setSubmitError(undefined);
  }

  const expiresAt =
    state.status === 'ready' ? (state.target.request?.expiresAt ?? null) : null;
  const { remainingMs } = useCountdown(expiresAt);

  const header = (
    <AppHeader
      title={t('pay.confirmTitle')}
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
        <EmptyState
          icon="alert-circle-outline"
          title={t(`pay.errors.${state.code}`, { defaultValue: t('pay.errors.failed') })}
          actionLabel={t('common.back')}
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const { target } = state;
  const fixed = target.request;
  const selected = target.acceptedProviders.find((p) => p.id === providerId) ?? null;
  const chosenProvider = selected ?? target.acceptedProviders[0] ?? null;
  const amountMinor = fixed ? fixed.amountMinor : parseAmountToMinor(amountText);
  const canPay =
    chosenProvider !== null && amountMinor !== null && amountMinor > 0 && !submitting;

  async function handlePay() {
    if (chosenProvider === null) {
      return;
    }
    if (amountMinor === null || amountMinor <= 0) {
      setAmountError(t('pay.errors.amountRequired'));
      return;
    }
    if (amountMinor > MAX_PAYMENT_MINOR) {
      setAmountError(t('pay.errors.amountTooLarge'));
      return;
    }

    setSubmitting(true);
    setSubmitError(undefined);
    try {
      const attempt = await services.pay.startPayment({
        kind,
        token,
        amountMinor,
        providerId: chosenProvider.id,
        idempotencyKey: idempotencyKey.current,
        scenario,
      });
      router.replace({ pathname: '/pay/status/[id]', params: { id: attempt.id } });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'failed';
      setSubmitError(t(`pay.errors.${code}`, { defaultValue: t('pay.errors.failed') }));
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <TestBanner />

      <AppCard style={styles.receiverCard}>
        <IconCircle name="storefront-outline" size={56} />
        <ThemedText type="small" themeColor="textSecondary">
          {t('pay.payTo')}
        </ThemedText>
        <ThemedText type="subtitle" style={styles.center}>
          {target.receiverName}
        </ThemedText>
        {fixed?.description ? (
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {fixed.description}
          </ThemedText>
        ) : null}
      </AppCard>

      {fixed ? (
        <AppCard style={styles.amountCard}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('pay.amount')}
          </ThemedText>
          <CurrencyText type="amount" amountMinor={fixed.amountMinor} currency={fixed.currency} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {t('pay.fixedAmount')}
          </ThemedText>
          {remainingMs !== null ? (
            <ThemedText type="smallBold" themeColor="warningText">
              {t('pay.expiresIn')} {formatRemaining(remainingMs)}
            </ThemedText>
          ) : null}
        </AppCard>
      ) : (
        <AppInput
          label={t('pay.amount')}
          prefix="ETB"
          mode="amount"
          placeholder="0.00"
          value={amountText}
          onChangeText={(value) => {
            setAmountText(value);
            setAmountError(undefined);
            touch();
          }}
          error={amountError}
          autoFocus
        />
      )}

      <View style={styles.section}>
        <SectionHeader title={t('pay.method')} />
        {target.acceptedProviders.length === 0 ? (
          <ThemedText themeColor="textSecondary">{t('pay.noMethods')}</ThemedText>
        ) : (
          <AppCard padded={false}>
            {target.acceptedProviders.map((provider, index, list) => {
              const isSelected = chosenProvider?.id === provider.id;
              return (
                <ProviderOption
                  key={provider.id}
                  name={provider.name}
                  isTest={provider.isTest}
                  selected={isSelected}
                  showDivider={index < list.length - 1}
                  onPress={() => {
                    setProviderId(provider.id);
                    touch();
                  }}
                />
              );
            })}
          </AppCard>
        )}
      </View>

      <AppCard style={styles.testCard}>
        <View style={styles.row}>
          <ThemedText type="smallBold">{t('pay.scenarioTitle')}</ThemedText>
          <TestBadge />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {t('pay.scenarioBody')}
        </ThemedText>
        <ChoiceChips
          options={SCENARIOS.map((value) => ({
            value,
            label: t(`pay.scenario.${value}`),
          }))}
          value={scenario}
          onChange={(value) => {
            setScenario(value);
            touch();
          }}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {t(`pay.scenarioHint.${scenario}`)}
        </ThemedText>
      </AppCard>

      <View style={styles.section}>
        <SectionHeader title={t('pay.reviewTitle')} />
        <AppCard style={styles.review}>
          <SummaryRow label={t('pay.summaryTo')} value={target.receiverName} />
          <SummaryRow label={t('pay.summaryMethod')} value={chosenProvider?.name ?? '-'} />
          <SummaryRow
            label={t('pay.summaryAmount')}
            value={amountMinor !== null && amountMinor > 0 ? formatMoney(amountMinor) : '-'}
          />
        </AppCard>
      </View>

      {submitError ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={
          amountMinor !== null && amountMinor > 0
            ? t('pay.payButton', { amount: formatMoney(amountMinor) })
            : t('pay.title')
        }
        size="lg"
        loading={submitting}
        disabled={!canPay}
        onPress={handlePay}
      />
    </ScreenContainer>
  );
}

function ProviderOption({
  name,
  isTest,
  selected,
  showDivider,
  onPress,
}: {
  name: string;
  isTest: boolean;
  selected: boolean;
  showDivider: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={name}
    >
      <ListRow
        showDivider={showDivider}
        leading={<IconCircle name="card-outline" size={44} />}
        title={
          <View style={styles.row}>
            <ThemedText style={styles.title} numberOfLines={1}>
              {name}
            </ThemedText>
            {isTest ? <TestBadge /> : null}
          </View>
        }
        trailing={<RadioMark selected={selected} />}
      />
    </Pressable>
  );
}

function RadioMark({ selected }: { selected: boolean }) {
  const theme = useTheme();
  return (
    <Ionicons
      name={selected ? 'radio-button-on' : 'radio-button-off'}
      size={24}
      color={selected ? theme.primary : theme.muted}
    />
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.summaryValue} numberOfLines={1}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  receiverCard: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  amountCard: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  center: {
    textAlign: 'center',
  },
  section: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
  testCard: {
    gap: Spacing.two,
    borderRadius: Radius.lg,
  },
  review: {
    gap: Spacing.two,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  summaryValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
__JOP_EOF__

write_file "src/features/pay/use-payment-status.ts"
cat > "src/features/pay/use-payment-status.ts" <<'__JOP_EOF__'
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { PaymentAttempt } from '@/types/domain';

const POLL_INTERVAL_MS = 1500;

/**
 * Asks the server for the verified status of a payment, again and again,
 * until it is confirmed or failed. The app never decides the result itself.
 */
export function usePaymentStatus(id: string) {
  const [attempt, setAttempt] = useState<PaymentAttempt | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    setChecking(true);
    try {
      const latest = await services.pay.getAttempt(id);
      if (mounted.current) {
        setAttempt(latest);
        setLoadFailed(false);
      }
    } catch {
      if (mounted.current) {
        setLoadFailed(true);
      }
    } finally {
      if (mounted.current) {
        setChecking(false);
      }
    }
  }, [id]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  const isFinal = attempt?.status === 'confirmed' || attempt?.status === 'failed';

  useEffect(() => {
    if (isFinal) {
      return;
    }
    const timer = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isFinal, refresh]);

  return { attempt, loadFailed, checking, isFinal, refresh };
}
__JOP_EOF__

write_file "src/features/pay/status-screen.tsx"
cat > "src/features/pay/status-screen.tsx" <<'__JOP_EOF__'
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  CurrencyText,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { usePaymentStatus } from './use-payment-status';

export default function PaymentStatusScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { attempt, loadFailed, checking, refresh } = usePaymentStatus(id);

  if (attempt === null) {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {loadFailed ? (
          <ErrorState
            title={t('home.errorTitle')}
            description={t('receive.errors.loadFailed')}
            retryLabel={t('common.retry')}
            onRetry={refresh}
          />
        ) : (
          <LoadingIndicator label={t('common.loading')} />
        )}
      </ScreenContainer>
    );
  }

  const goHome = () => router.replace('/');

  // Success is only ever shown for "confirmed", which the server sets after verification.
  let title: string;
  let body: string;
  let tone: ThemeColor;
  let textTone: ThemeColor;

  switch (attempt.status) {
    case 'confirmed':
      title = t('pay.status.confirmedTitle');
      body = t('pay.status.confirmedBody');
      tone = 'success';
      textTone = 'successText';
      break;
    case 'failed':
      title = t('pay.status.failedTitle');
      body = t('pay.status.failedBody');
      tone = 'danger';
      textTone = 'dangerText';
      break;
    case 'pending':
      title = t('pay.status.pendingTitle');
      body =
        attempt.pendingReason === 'provider_timeout'
          ? t('pay.status.pendingTimeout')
          : t('pay.status.pendingDelayed');
      tone = 'warning';
      textTone = 'warningText';
      break;
    case 'processing':
    default:
      title = t('pay.status.processingTitle');
      body = t('pay.status.processingBody');
      tone = 'primary';
      textTone = 'primary';
      break;
  }

  const iconName =
    attempt.status === 'confirmed'
      ? 'checkmark-circle'
      : attempt.status === 'failed'
        ? 'close-circle'
        : 'time';

  return (
    <ScreenContainer hasTabBar={false}>
      <TestBanner />

      <View style={styles.hero} accessibilityLiveRegion="polite">
        <View style={[styles.iconCircle, { backgroundColor: `${theme[tone]}26` }]}>
          {attempt.status === 'processing' ? (
            <ActivityIndicator size="large" color={theme.primary} />
          ) : (
            <Ionicons name={iconName} size={48} color={theme[tone]} />
          )}
        </View>
        <ThemedText type="title" themeColor={textTone} style={styles.center}>
          {title}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {body}
        </ThemedText>
      </View>

      <AppCard style={styles.summary}>
        <View style={styles.badgeRow}>{attempt.isTest ? <TestBadge /> : null}</View>
        <CurrencyText
          type="amount"
          amountMinor={attempt.amountMinor}
          currency={attempt.currency}
          style={styles.center}
        />
        <Row label={t('pay.summaryTo')} value={attempt.receiverName} />
        <Row label={t('pay.summaryMethod')} value={attempt.providerName} />
      </AppCard>

      {attempt.duplicateCallbackIgnored ? (
        <AppCard>
          <ThemedText type="small" themeColor="testText">
            {t('pay.status.duplicateNote')}
          </ThemedText>
        </AppCard>
      ) : null}

      {attempt.status === 'confirmed' ? (
        <View style={styles.actions}>
          <AppButton
            title={t('pay.status.viewReceipt')}
            icon="receipt-outline"
            size="lg"
            onPress={() =>
              router.push({
                pathname: '/receipt/[id]',
                params: { id: attempt.transactionId },
              })
            }
          />
          <AppButton title={t('pay.status.done')} variant="ghost" onPress={goHome} />
        </View>
      ) : attempt.status === 'failed' ? (
        <View style={styles.actions}>
          <AppButton
            title={t('pay.status.tryAgain')}
            size="lg"
            onPress={() => router.replace('/pay')}
          />
          <AppButton title={t('pay.status.backHome')} variant="ghost" onPress={goHome} />
        </View>
      ) : (
        <View style={styles.actions}>
          {attempt.status === 'pending' ? (
            <AppButton
              title={t('pay.status.checkAgain')}
              variant="secondary"
              loading={checking}
              onPress={refresh}
            />
          ) : null}
          <AppButton title={t('pay.status.backHome')} variant="ghost" onPress={goHome} />
        </View>
      )}
    </ScreenContainer>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.rowValue} numberOfLines={1}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingTop: Spacing.three,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  summary: {
    gap: Spacing.two,
  },
  badgeRow: {
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  rowValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
  actions: {
    gap: Spacing.two,
  },
});
__JOP_EOF__

write_file "src/features/receipt/receipt-screen.tsx"
cat > "src/features/receipt/receipt-screen.tsx" <<'__JOP_EOF__'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  CurrencyText,
  EmptyState,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  StatusBadge,
  TestBadge,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { formatDateTime } from '@/lib/time';
import { services } from '@/services';
import type { Receipt } from '@/types/domain';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'unavailable' }
  | { status: 'ready'; receipt: Receipt };

export default function ReceiptScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<State>({ status: 'loading' });
  const mounted = useRef(true);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const receipt = await services.pay.getReceipt(id);
      if (mounted.current) {
        setState({ status: 'ready', receipt });
      }
    } catch (error) {
      if (!mounted.current) {
        return;
      }
      // A receipt exists only for a verified, confirmed payment.
      setState({
        status:
          error instanceof Error && error.message === 'not_confirmed'
            ? 'unavailable'
            : 'error',
      });
    }
  }, [id]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const header = (
    <AppHeader
      title={t('receipt.title')}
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

  if (state.status === 'unavailable') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <EmptyState
          icon="receipt-outline"
          title={t('receipt.onlyConfirmed')}
          actionLabel={t('common.back')}
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <ErrorState
          title={t('home.errorTitle')}
          description={t('receipt.loadFailed')}
          retryLabel={t('common.retry')}
          onRetry={load}
        />
      </ScreenContainer>
    );
  }

  const { receipt } = state;
  const isPaid = receipt.direction === 'paid';

  async function handleShare() {
    try {
      await Share.share({
        message: t('receipt.shareText', {
          reference: receipt.reference,
          amount: formatMoney(receipt.amountMinor, receipt.currency),
          direction: isPaid ? t('receipt.sharePaid') : t('receipt.shareReceived'),
          name: receipt.counterpartyName,
          date: formatDateTime(receipt.confirmedAt),
        }),
      });
    } catch {
      // Closing the share sheet needs no message.
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <AppCard style={styles.card}>
        <View style={styles.badges}>
          <StatusBadge status="confirmed" />
          {receipt.isTest ? <TestBadge /> : null}
        </View>

        <CurrencyText
          type="amount"
          amountMinor={receipt.amountMinor}
          currency={receipt.currency}
          style={styles.center}
        />

        <View style={styles.details}>
          <Row
            label={isPaid ? t('receipt.paidTo') : t('receipt.receivedFrom')}
            value={receipt.counterpartyName}
          />
          <Row label={t('receipt.method')} value={receipt.providerName} />
          <Row label={t('receipt.date')} value={formatDateTime(receipt.confirmedAt)} />
          <Row label={t('receipt.receiptNumber')} value={receipt.reference} selectable />
          <Row
            label={t('receipt.providerReference')}
            value={receipt.providerReference}
            selectable
          />
        </View>
      </AppCard>

      <AppButton
        title={t('receipt.share')}
        icon="share-outline"
        variant="secondary"
        onPress={handleShare}
      />
    </ScreenContainer>
  );
}

function Row({
  label,
  value,
  selectable,
}: {
  label: string;
  value: string;
  selectable?: boolean;
}) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.rowValue} selectable={selectable}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
  details: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  rowValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
__JOP_EOF__

write_file "src/app/pay/index.tsx"
cat > "src/app/pay/index.tsx" <<'__JOP_EOF__'
import PayScreen from '@/features/pay/pay-screen';

export default PayScreen;
__JOP_EOF__

write_file "src/app/pay/confirm.tsx"
cat > "src/app/pay/confirm.tsx" <<'__JOP_EOF__'
import ConfirmScreen from '@/features/pay/confirm-screen';

export default ConfirmScreen;
__JOP_EOF__

write_file "src/app/pay/status/[id].tsx"
cat > "src/app/pay/status/[id].tsx" <<'__JOP_EOF__'
import PaymentStatusScreen from '@/features/pay/status-screen';

export default PaymentStatusScreen;
__JOP_EOF__

write_file "src/app/receipt/[id].tsx"
cat > "src/app/receipt/[id].tsx" <<'__JOP_EOF__'
import ReceiptScreen from '@/features/receipt/receipt-screen';

export default ReceiptScreen;
__JOP_EOF__

echo
echo "Done. A backup of your previous src/ is in .jop-backup-a1-pay/"
echo
echo "Next:"
echo "  1) npx expo install expo-camera"
echo "  2) npx expo start --clear --tunnel ngrok"
echo "  3) In a second terminal: cd ~/jimma-open-pay/apps/mobile && npx tsc --noEmit"
