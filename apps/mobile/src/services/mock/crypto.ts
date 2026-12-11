/**
 * MOCK ONLY. A small non-cryptographic hash so the mock server never keeps a
 * password as plain text. The real server uses Argon2id or bcrypt.
 */
export function mockHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function hashPassword(password: string, salt: string): string {
  return `${salt}$${mockHash(`${salt}:${password}`)}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const salt = stored.split('$')[0] ?? '';
  return hashPassword(password, salt) === stored;
}
