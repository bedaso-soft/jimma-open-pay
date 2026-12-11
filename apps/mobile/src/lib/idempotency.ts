/**
 * Creates a key that identifies one payment on the server. Sending the same
 * key again returns the same payment instead of charging twice. The real app
 * will use a proper UUID generator (expo-crypto); this is enough for the mock.
 */
export function newIdempotencyKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
