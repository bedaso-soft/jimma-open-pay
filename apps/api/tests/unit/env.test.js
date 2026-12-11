import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from '../../src/config/env.js';

const baseEnv = {
  NODE_ENV: 'development',
  PORT: '5000',
  MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
  JWT_SECRET: 'test-secret-for-unit-tests-123456',
};

describe('parseEnv', () => {
  it('parses valid development environment with sensible defaults', () => {
    const env = parseEnv(baseEnv);

    assert.equal(env.NODE_ENV, 'development');
    assert.equal(env.PORT, 5000);
    assert.equal(env.MONGODB_URI, baseEnv.MONGODB_URI);
    assert.deepEqual(env.ALLOWED_ORIGINS, ['http://localhost:5173']);
    assert.equal(env.TRUST_PROXY, false);
    assert.equal(env.USED_DEPRECATED_MONGODB_URL, false);
  });

  it('supports deprecated MONGODB_URL fallback without crashing', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      MONGODB_URL: 'mongodb+srv://cluster.example.com/db',
      JWT_SECRET: 'test-secret',
    });

    assert.equal(env.MONGODB_URI, 'mongodb+srv://cluster.example.com/db');
    assert.equal(env.USED_DEPRECATED_MONGODB_URL, true);
  });

  it('rejects missing or malformed MONGODB_URI', () => {
    assert.throws(
      () => parseEnv({ JWT_SECRET: 'secret' }),
      /MONGODB_URI is required/
    );

    assert.throws(
      () => parseEnv({ MONGODB_URI: 'postgres://localhost/db', JWT_SECRET: 'secret' }),
      /must start with mongodb:\/\//
    );
  });

  it('enforces strict production requirements for JWT_SECRET and CLIENT_URL', () => {
    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: 'production',
          MONGODB_URI: baseEnv.MONGODB_URI,
          JWT_SECRET: 'short',
          CLIENT_URL: 'https://pay.jimma.example',
        }),
      /at least 32 characters in production/
    );

    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: 'production',
          MONGODB_URI: baseEnv.MONGODB_URI,
          JWT_SECRET: 'a-very-strong-production-secret-32-plus-chars',
        }),
      /CLIENT_URL is required in production/
    );

    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: 'production',
          MONGODB_URI: baseEnv.MONGODB_URI,
          JWT_SECRET: 'a-very-strong-production-secret-32-plus-chars',
          CLIENT_URL: 'https://pay.jimma.example',
        }),
      /PROVIDER_CREDENTIALS_KEY.*required in production/
    );

    assert.throws(
      () =>
        parseEnv({
          NODE_ENV: 'production',
          MONGODB_URI: baseEnv.MONGODB_URI,
          JWT_SECRET: 'a-very-strong-production-secret-32-plus-chars',
          PROVIDER_CREDENTIALS_KEY: 'a-very-strong-production-secret-32-plus-chars',
          CLIENT_URL: 'https://pay.jimma.example',
        }),
      /must be separate from JWT_SECRET/
    );
  });

  it('rejects wildcard or invalid CLIENT_URL origins and normalizes comma-separated origins', () => {
    assert.throws(
      () => parseEnv({ ...baseEnv, CLIENT_URL: '*' }),
      /must not contain wildcard/
    );

    assert.throws(
      () => parseEnv({ ...baseEnv, CLIENT_URL: 'ftp://invalid.local' }),
      /must use http or https/
    );

    const env = parseEnv({
      ...baseEnv,
      CLIENT_URL: 'https://app.example.com/, https://admin.example.com, https://app.example.com',
    });
    assert.deepEqual(env.ALLOWED_ORIGINS, [
      'https://app.example.com',
      'https://admin.example.com',
    ]);
  });

  it('validates TRUST_PROXY and PORT bounds', () => {
    assert.equal(parseEnv({ ...baseEnv, TRUST_PROXY: '1' }).TRUST_PROXY, 1);
    assert.equal(parseEnv({ ...baseEnv, TRUST_PROXY: 'true' }).TRUST_PROXY, true);

    assert.throws(
      () => parseEnv({ ...baseEnv, TRUST_PROXY: 'invalid' }),
      /TRUST_PROXY/
    );

    assert.throws(
      () => parseEnv({ ...baseEnv, PORT: '70000' }),
      /PORT/
    );
  });
});
