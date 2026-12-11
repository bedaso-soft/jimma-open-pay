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
