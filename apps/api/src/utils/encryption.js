import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const HKDF_SALT = 'jimma-open-pay:provider-credentials:salt:v1';
const HKDF_INFO = 'jimma-open-pay:provider-credentials:aes-256-gcm:v1';

const deriveKey = (rawSecret) =>
  Buffer.from(
    crypto.hkdfSync('sha256', Buffer.from(rawSecret, 'utf8'), HKDF_SALT, HKDF_INFO, 32)
  );

export const createCredentialCipher = ({ env }) => {
  if (env.NODE_ENV === 'production' && !env.PROVIDER_CREDENTIALS_KEY) {
    throw new Error(
      'PROVIDER_CREDENTIALS_KEY is required in production for credential encryption'
    );
  }

  const keyMaterial = env.PROVIDER_CREDENTIALS_KEY || env.JWT_SECRET;
  const key = deriveKey(keyMaterial);

  const encryptJson = (payload) => {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const plaintext = JSON.stringify(payload ?? {});
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return {
      version: 1,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ciphertext: encrypted.toString('base64'),
    };
  };

  const decryptJson = (envelope) => {
    if (!envelope || !envelope.iv || !envelope.tag || !envelope.ciphertext) {
      return {};
    }

    const decipher = crypto.createDecipheriv(
      ALGORITHM,
      key,
      Buffer.from(envelope.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]);

    return JSON.parse(decrypted.toString('utf8'));
  };

  return {
    encryptJson,
    decryptJson,
  };
};
