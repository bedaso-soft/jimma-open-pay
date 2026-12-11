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
