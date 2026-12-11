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
