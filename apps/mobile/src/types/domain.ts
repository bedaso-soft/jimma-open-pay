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
