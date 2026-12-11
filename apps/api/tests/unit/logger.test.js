import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from '../../src/utils/logger.js';

describe('logger', () => {
  it('redacts sensitive keys, connection strings, and bearer tokens', () => {
    const entries = [];
    const originalInfo = console.info;
    console.info = (line) => entries.push(JSON.parse(line));

    try {
      const logger = createLogger({ level: 'info' });
      logger.info('Checking redaction', {
        requestId: 'req-12345678',
        password: 'plain-password',
        jwtToken: 'eyJhbGciOiJIUzI1NiJ9.payload.sig',
        headers: {
          authorization: 'Bearer super-secret-jwt-value',
        },
        uri: 'mongodb+srv://admin:supersecret@cluster0.mongodb.net/jimma',
      });
    } finally {
      console.info = originalInfo;
    }

    assert.equal(entries.length, 1);
    const entry = entries[0];
    assert.equal(entry.requestId, 'req-12345678');
    assert.equal(entry.password, '[REDACTED]');
    assert.equal(entry.jwtToken, '[REDACTED]');
    assert.equal(entry.headers.authorization, '[REDACTED]');
    assert.equal(
      entry.uri,
      'mongodb+srv://[REDACTED]@cluster0.mongodb.net/jimma'
    );
  });
});
