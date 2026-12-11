#!/usr/bin/env bash
# Jimma Open Pay, A1 part 3: Activity (list, filters, search, detail, status history).
# Run from ~/jimma-open-pay/apps/mobile :   bash apply-a1-activity.sh
# Your whole src/ folder is copied to .jop-backup-a1-activity/ before anything changes.
set -euo pipefail

if [ ! -f package.json ] || [ ! -f "src/app/pay/index.tsx" ]; then
  echo "Run this from apps/mobile, after the Pay step (apply-a1-pay.sh) has been applied." >&2
  exit 1
fi

if [ -d ".jop-backup-a1-activity" ]; then
  echo "Backup folder .jop-backup-a1-activity already exists. Remove or rename it, then run again." >&2
  exit 1
fi

mkdir -p .jop-backup-a1-activity
cp -r src .jop-backup-a1-activity/src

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

export interface AppServices {
  home: HomeService;
  activity: ActivityService;
  providers: ProvidersService;
  receive: ReceiveService;
  pay: PayService;
  testTools: TestToolsService;
}
__JOP_EOF__

write_file "src/services/index.ts"
cat > "src/services/index.ts" <<'__JOP_EOF__'
import { mockActivityService } from './mock/activity-service';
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
  pay: mockPayService,
  testTools: mockTestTools,
};
__JOP_EOF__

write_file "src/services/mock/store.ts"
cat > "src/services/mock/store.ts" <<'__JOP_EOF__'
import type {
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
  /** Status history per transaction id, recorded as events are applied. */
  history: Record<string, TransactionHistoryEntry[]>;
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
  history: {},
  processedEvents: new Set<string>(),
  demoPaid: new Set<string>(),
  demoRequestExpiresAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
  staticQrToken: 'rcv_demo4f8k2m9x1a7q',
  staticQrActive: true,
  counters: { request: 0, transaction: 12, attempt: 0 },
};

export type { RawRequest };

export function recordHistory(
  transactionId: string,
  entry: TransactionHistoryEntry,
): void {
  store.history[transactionId] = [...(store.history[transactionId] ?? []), entry];
}
__JOP_EOF__

write_file "src/services/mock/helpers.ts"
cat > "src/services/mock/helpers.ts" <<'__JOP_EOF__'
import type { PaymentRequest } from '@/types/domain';

import type { RawRequest } from './store';

export function delay(ms = 350): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Mock only. The real server uses a cryptographically secure generator. */
export function randomToken(prefix: string, length = 16): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}_${out}`;
}

/** A pending request past its expiry time is reported as expired. */
export function withDerivedStatus(request: RawRequest): PaymentRequest {
  if (
    request.status === 'pending' &&
    new Date(request.expiresAt).getTime() <= Date.now()
  ) {
    return { ...request, status: 'expired' };
  }
  return request;
}

/** The provider's own reference for a confirmed payment (simulated). */
export function providerReferenceFor(transactionReference: string): string {
  const suffix = transactionReference.replace(/^JOP-TEST-/, '');
  return `MOCK-${suffix.padStart(8, '0')}`;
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
import type { TestToolsService } from '@/services/types';
import type { Transaction } from '@/types/domain';

import { delay, withDerivedStatus } from './helpers';
import { recordHistory, store } from './store';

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
};
__JOP_EOF__

write_file "src/services/mock/activity-service.ts"
cat > "src/services/mock/activity-service.ts" <<'__JOP_EOF__'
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
__JOP_EOF__

write_file "src/features/activity/filters.ts"
cat > "src/features/activity/filters.ts" <<'__JOP_EOF__'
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
__JOP_EOF__

write_file "src/features/activity/use-activity.ts"
cat > "src/features/activity/use-activity.ts" <<'__JOP_EOF__'
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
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

write_file "src/features/activity/activity-screen.tsx"
cat > "src/features/activity/activity-screen.tsx" <<'__JOP_EOF__'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  AppInput,
  ChoiceChips,
  EmptyState,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';

import {
  ACTIVITY_FILTERS,
  groupByDay,
  isActivityFilter,
  matchesFilter,
  matchesSearch,
  type ActivityFilter,
} from './filters';
import { TransactionRow } from './transaction-row';
import { useActivity } from './use-activity';

export default function ActivityScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ filter?: string }>();
  const { state, refreshing, reload, refresh } = useActivity();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ActivityFilter>('all');

  // Other screens can open Activity already filtered, for example "pending".
  useEffect(() => {
    if (isActivityFilter(params.filter)) {
      setFilter(params.filter);
    }
  }, [params.filter]);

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
          description={t('activity.loadError')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const all = state.transactions;
  const visible = all.filter(
    (tx) => matchesFilter(tx, filter) && matchesSearch(tx, query),
  );
  const groups = groupByDay(visible);
  const isFiltering = filter !== 'all' || query.trim() !== '';

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={refresh}>
      <ThemedText type="title">{t('activity.title')}</ThemedText>

      <TestBanner />

      <AppInput
        label={t('activity.searchLabel')}
        placeholder={t('activity.searchPlaceholder')}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      <ChoiceChips
        options={ACTIVITY_FILTERS.map((value) => ({
          value,
          label: t(`activity.filter.${value}`),
        }))}
        value={filter}
        onChange={setFilter}
      />

      {all.length === 0 ? (
        <AppCard>
          <EmptyState
            icon="receipt-outline"
            title={t('activity.emptyTitle')}
            description={t('activity.emptyBody')}
          />
        </AppCard>
      ) : visible.length === 0 ? (
        <AppCard>
          <EmptyState
            icon="search-outline"
            title={t('activity.noResultsTitle')}
            description={t('activity.noResultsBody')}
            actionLabel={isFiltering ? t('activity.clearFilters') : undefined}
            onAction={() => {
              setQuery('');
              setFilter('all');
            }}
          />
        </AppCard>
      ) : (
        groups.map((group) => (
          <View key={group.key} style={styles.group}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {t(`activity.group.${group.key}`)}
            </ThemedText>
            <AppCard padded={false}>
              {group.items.map((transaction, index) => (
                <TransactionRow
                  key={transaction.id}
                  transaction={transaction}
                  showDivider={index < group.items.length - 1}
                  onPress={() =>
                    router.push({
                      pathname: '/transaction/[id]',
                      params: { id: transaction.id },
                    })
                  }
                />
              ))}
            </AppCard>
          </View>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: Spacing.two,
  },
});
__JOP_EOF__

write_file "src/features/activity/use-transaction.ts"
cat > "src/features/activity/use-transaction.ts" <<'__JOP_EOF__'
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { TransactionDetail } from '@/types/domain';

export type TransactionState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; detail: TransactionDetail };

export function useTransaction(id: string) {
  const [state, setState] = useState<TransactionState>({ status: 'loading' });
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'silent') => {
      if (mode === 'initial') {
        setState({ status: 'loading' });
      }
      try {
        const detail = await services.activity.getTransaction(id);
        if (mounted.current) {
          hasData.current = true;
          setState({ status: 'ready', detail });
        }
      } catch {
        if (mounted.current && mode === 'initial') {
          setState({ status: 'error' });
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

  // Reloads when you come back, for example from the payment status screen.
  useFocusEffect(
    useCallback(() => {
      void load(hasData.current ? 'silent' : 'initial');
    }, [load]),
  );

  return { state, reload: () => load('initial') };
}
__JOP_EOF__

write_file "src/features/activity/history-timeline.tsx"
cat > "src/features/activity/history-timeline.tsx" <<'__JOP_EOF__'
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDateTime } from '@/lib/time';
import type {
  TransactionHistoryEntry,
  TransactionHistoryKind,
} from '@/types/domain';

const TONE: Record<TransactionHistoryKind, ThemeColor> = {
  initiated: 'primary',
  pending: 'warning',
  confirmed: 'success',
  failed: 'danger',
  expired: 'muted',
  reversed: 'danger',
};

export type HistoryTimelineProps = {
  entries: TransactionHistoryEntry[];
};

/** A vertical list of what happened to a payment, oldest first. */
export function HistoryTimeline({ entries }: HistoryTimelineProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View>
      {entries.map((entry, index) => {
        const isLast = index === entries.length - 1;
        const reason = entry.pendingReason
          ? t(`activity.pendingReason.${entry.pendingReason}`)
          : null;

        return (
          <View
            key={`${entry.kind}-${entry.at}-${index}`}
            style={styles.row}
            accessible
            accessibilityLabel={`${t(`activity.historyKind.${entry.kind}`)}, ${formatDateTime(entry.at)}`}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: theme[TONE[entry.kind]] }]} />
              {!isLast ? (
                <View style={[styles.line, { backgroundColor: theme.border }]} />
              ) : null}
            </View>
            <View style={[styles.body, !isLast && styles.bodySpacing]}>
              <ThemedText type="smallBold">
                {t(`activity.historyKind.${entry.kind}`)}
              </ThemedText>
              {reason ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {reason}
                </ThemedText>
              ) : null}
              <ThemedText type="small" themeColor="textSecondary">
                {formatDateTime(entry.at)}
              </ThemedText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  rail: {
    alignItems: 'center',
    width: 14,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: Radius.pill,
    marginTop: Spacing.one + Spacing.half,
  },
  line: {
    flex: 1,
    width: 2,
    marginTop: Spacing.one,
  },
  body: {
    flex: 1,
    gap: Spacing.half,
  },
  bodySpacing: {
    paddingBottom: Spacing.three,
  },
});
__JOP_EOF__

write_file "src/features/activity/transaction-detail-screen.tsx"
cat > "src/features/activity/transaction-detail-screen.tsx" <<'__JOP_EOF__'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  CurrencyText,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDateTime } from '@/lib/time';

import { HistoryTimeline } from './history-timeline';
import { useTransaction } from './use-transaction';

export default function TransactionDetailScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, reload } = useTransaction(id);

  const header = (
    <AppHeader
      title={t('activity.detailTitle')}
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
          description={t('activity.loadError')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const { transaction, history, providerReference, hasReceipt, attemptId } =
    state.detail;
  const isReceived = transaction.direction === 'received';
  const isConfirmed = transaction.status === 'confirmed';

  // A message that matches what is actually known about the payment.
  let noteKey: string | null = null;
  let noteTone: ThemeColor = 'warning';
  if (transaction.status === 'pending') {
    noteKey = isReceived ? 'activity.note.pendingReceived' : 'activity.note.pendingPaid';
  } else if (transaction.status === 'failed') {
    noteKey = 'activity.note.failed';
    noteTone = 'danger';
  } else if (transaction.status === 'expired') {
    noteKey = 'activity.note.expired';
    noteTone = 'muted';
  } else if (transaction.status === 'reversed') {
    noteKey = 'activity.note.reversed';
    noteTone = 'danger';
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <TestBanner />

      <AppCard style={styles.hero}>
        <View style={styles.badges}>
          <StatusBadge status={transaction.status} />
          {transaction.isTest ? <TestBadge /> : null}
        </View>

        <CurrencyText
          type="amount"
          amountMinor={transaction.amountMinor}
          currency={transaction.currency}
          // Only a confirmed payment gets the "+" and the success color.
          showSign={isReceived && isConfirmed}
          themeColor={isReceived && isConfirmed ? 'successText' : 'text'}
          style={styles.center}
        />

        <ThemedText themeColor="textSecondary" style={styles.center}>
          {isReceived ? t('receipt.receivedFrom') : t('receipt.paidTo')}{' '}
          <ThemedText type="smallBold">{transaction.counterpartyName}</ThemedText>
        </ThemedText>
      </AppCard>

      {noteKey ? (
        <AppCard style={{ borderColor: theme[noteTone] }}>
          <ThemedText type="small">{t(noteKey)}</ThemedText>
        </AppCard>
      ) : null}

      <AppCard style={styles.details}>
        <Row label={t('activity.reference')} value={transaction.reference} selectable />
        <Row label={t('activity.method')} value={transaction.providerName} />
        {providerReference ? (
          <Row
            label={t('activity.providerReference')}
            value={providerReference}
            selectable
          />
        ) : null}
        <Row label={t('activity.started')} value={formatDateTime(transaction.createdAt)} />
        {transaction.confirmedAt ? (
          <Row
            label={t('activity.confirmedAt')}
            value={formatDateTime(transaction.confirmedAt)}
          />
        ) : null}
      </AppCard>

      <View style={styles.section}>
        <SectionHeader title={t('activity.history')} />
        <AppCard>
          <HistoryTimeline entries={history} />
        </AppCard>
      </View>

      <View style={styles.actions}>
        {hasReceipt ? (
          <AppButton
            title={t('receipt.view')}
            icon="receipt-outline"
            size="lg"
            onPress={() =>
              router.push({ pathname: '/receipt/[id]', params: { id: transaction.id } })
            }
          />
        ) : (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {t('activity.noReceiptYet')}
          </ThemedText>
        )}

        {transaction.status === 'pending' && !isReceived && attemptId ? (
          <AppButton
            title={t('activity.checkStatus')}
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/pay/status/[id]', params: { id: attemptId } })
            }
          />
        ) : null}
      </View>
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
  hero: {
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
  section: {
    gap: Spacing.three,
  },
  actions: {
    gap: Spacing.two,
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

write_file "src/features/home/recent-activity.tsx"
cat > "src/features/home/recent-activity.tsx" <<'__JOP_EOF__'
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppCard, EmptyState, SectionHeader } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { TransactionRow } from '@/features/activity/transaction-row';
import type { Transaction } from '@/types/domain';

export type RecentActivityProps = {
  transactions: Transaction[];
  onSeeAll: () => void;
  onOpenTransaction: (id: string) => void;
};

export function RecentActivity({
  transactions,
  onSeeAll,
  onOpenTransaction,
}: RecentActivityProps) {
  const { t } = useTranslation();

  return (
    <View style={{ gap: Spacing.three }}>
      <SectionHeader
        title={t('home.recentActivity')}
        actionLabel={transactions.length > 0 ? t('common.seeAll') : undefined}
        onAction={onSeeAll}
      />

      {transactions.length === 0 ? (
        <AppCard>
          <EmptyState
            icon="receipt-outline"
            title={t('home.noActivityTitle')}
            description={t('home.noActivityBody')}
          />
        </AppCard>
      ) : (
        <AppCard padded={false}>
          {transactions.map((transaction, index) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              showDivider={index < transactions.length - 1}
              onPress={() => onOpenTransaction(transaction.id)}
            />
          ))}
        </AppCard>
      )}
    </View>
  );
}
__JOP_EOF__

write_file "src/app/(tabs)/activity.tsx"
cat > "src/app/(tabs)/activity.tsx" <<'__JOP_EOF__'
import ActivityScreen from '@/features/activity/activity-screen';

export default ActivityScreen;
__JOP_EOF__

write_file "src/app/transaction/[id].tsx"
cat > "src/app/transaction/[id].tsx" <<'__JOP_EOF__'
import TransactionDetailScreen from '@/features/activity/transaction-detail-screen';

export default TransactionDetailScreen;
__JOP_EOF__

echo
echo "Done. A backup of your previous src/ is in .jop-backup-a1-activity/"
echo
echo "No new packages are needed. Next:"
echo "  1) npx expo start --clear --tunnel ngrok"
echo "  2) In a second terminal: cd ~/jimma-open-pay/apps/mobile && npx tsc --noEmit"
