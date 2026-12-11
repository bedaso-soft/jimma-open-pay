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
