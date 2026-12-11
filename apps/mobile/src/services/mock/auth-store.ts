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
