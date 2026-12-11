/**
 * Payment links and QR contents.
 *
 * A QR or link carries only an opaque token that the server resolves. It never
 * contains an amount for a static QR, and never any account number, password
 * or provider credential.
 *
 * Until the web payment page exists, links use the app's own scheme. Later the
 * base becomes the public web address, so guests without the app can pay too.
 */
export const PAYMENT_LINK_BASE = 'jimmaopenpay://pay';

export function buildReceiverLink(token: string): string {
  return `${PAYMENT_LINK_BASE}/r/${token}`;
}

export function buildRequestLink(token: string): string {
  return `${PAYMENT_LINK_BASE}/q/${token}`;
}

export function buildCollectionLink(token: string): string {
  return `${PAYMENT_LINK_BASE}/c/${token}`;
}

export type ParsedPaymentLink = {
  type: 'receiver' | 'request' | 'collection';
  token: string;
};

const LINK_PATTERN = /^jimmaopenpay:\/\/pay\/(r|q|c)\/([A-Za-z0-9_-]{8,64})$/;

/** Returns null for anything that is not a valid Jimma Open Pay link. */
export function parsePaymentLink(input: string): ParsedPaymentLink | null {
  const match = LINK_PATTERN.exec(input.trim());
  if (!match) {
    return null;
  }
  return {
    type: match[1] === 'r' ? 'receiver' : match[1] === 'q' ? 'request' : 'collection',
    token: match[2] ?? '',
  };
}
