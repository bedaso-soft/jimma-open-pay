import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from '../../src/config/env.js';
import { createTokenService } from '../../src/modules/auth/token.service.js';

const env = parseEnv({
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
  JWT_SECRET: 'access-secret-value-for-testing-32-chars',
  JWT_REFRESH_SECRET: 'refresh-secret-value-for-testing-32-chars',
});

describe('tokenService', () => {
  it('signs and verifies access and refresh tokens with separate audiences', () => {
    const tokenService = createTokenService({ env });

    const access = tokenService.signAccessToken({
      userId: 'user-1',
      sessionId: 'fam-1',
    });
    const refresh = tokenService.signRefreshToken({
      userId: 'user-1',
    });

    const accessPayload = tokenService.verifyAccessToken(access.token);
    assert.equal(accessPayload.sub, 'user-1');
    assert.equal(accessPayload.type, 'access');

    const refreshPayload = tokenService.verifyRefreshToken(refresh.token);
    assert.equal(refreshPayload.sub, 'user-1');
    assert.equal(refreshPayload.type, 'refresh');
    assert.equal(refreshPayload.familyId, refresh.familyId);

    assert.throws(() => tokenService.verifyAccessToken(refresh.token));
    assert.throws(() => tokenService.verifyRefreshToken(access.token));
  });

  it('produces deterministic SHA-256 hashes for refresh tokens', () => {
    const tokenService = createTokenService({ env });
    const h1 = tokenService.hashToken('sample-token');
    const h2 = tokenService.hashToken('sample-token');

    assert.equal(h1, h2);
    assert.equal(h1.length, 64);
    assert.notEqual(h1, 'sample-token');
  });
});
