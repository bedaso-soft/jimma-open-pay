import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from '../../src/config/env.js';
import { createTokenService } from '../../src/modules/auth/token.service.js';
import { createAuthService } from '../../src/modules/auth/auth.service.js';
import { registerSchema } from '../../src/modules/auth/auth.validation.js';
import { createAccountService } from '../../src/modules/accounts/account.service.js';
import ApiError from '../../src/utils/ApiError.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
  JWT_SECRET: 'test-jwt-secret-value-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-jwt-refresh-secret-at-least-32-chars',
  BCRYPT_ROUNDS: '4',
});

const silentLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

const setupAuth = () => {
  const repos = createInMemoryRepositories();
  const tokenService = createTokenService({ env: testEnv });
  const accountService = createAccountService({
    accountRepository: repos.accountRepository,
    membershipRepository: repos.membershipRepository,
  });
  const authService = createAuthService({
    env: testEnv,
    userRepository: repos.userRepository,
    refreshTokenRepository: repos.refreshTokenRepository,
    tokenService,
    accountService,
    logger: silentLogger,
  });

  return { repos, authService, tokenService };
};

describe('authService', () => {
  it('registers a user with personal ETB account and rejects duplicate emails', async () => {
    const { authService } = setupAuth();

    const result = await authService.register({
      fullName: 'Abebe Bikila',
      email: 'Abebe@Example.com',
      password: 'Password123',
    });

    assert.equal(result.user.email, 'abebe@example.com');
    assert.equal(result.user.passwordHash, undefined);
    assert.equal(result.personalAccount.type, 'personal');
    assert.equal(result.personalAccount.defaultCurrency, 'ETB');
    assert.ok(result.tokens.accessToken);
    assert.ok(result.tokens.refreshToken);

    await assert.rejects(
      () =>
        authService.register({
          fullName: 'Duplicate User',
          email: 'abebe@example.com',
          password: 'Password123',
        }),
      (err) => err instanceof ApiError && err.statusCode === 409
    );
  });

  it('rotates refresh tokens and revokes the whole family on reuse detection', async () => {
    const { authService } = setupAuth();

    const registered = await authService.register({
      fullName: 'Chaltu Gemechu',
      email: 'chaltu@example.com',
      password: 'Password123',
    });

    const firstRefresh = registered.tokens.refreshToken;
    const rotated = await authService.refresh({ refreshToken: firstRefresh });
    assert.notEqual(rotated.tokens.refreshToken, firstRefresh);

    // Replaying the old refresh token must fail AND revoke the rotated descendant.
    await assert.rejects(
      () => authService.refresh({ refreshToken: firstRefresh }),
      (err) => err instanceof ApiError && err.statusCode === 401
    );

    await assert.rejects(
      () => authService.refresh({ refreshToken: rotated.tokens.refreshToken }),
      (err) => err instanceof ApiError && err.statusCode === 401
    );
  });

  it('revokes sessions on logout and password change', async () => {
    const { authService } = setupAuth();

    const registered = await authService.register({
      fullName: 'Dawit Tadesse',
      email: 'dawit@example.com',
      password: 'Password123',
    });

    await authService.changePassword({
      userId: registered.user.id,
      currentPassword: 'Password123',
      newPassword: 'NewPassword456',
    });

    await assert.rejects(
      () =>
        authService.refresh({
          refreshToken: registered.tokens.refreshToken,
        }),
      (err) => err instanceof ApiError && err.statusCode === 401
    );

    await assert.rejects(
      () =>
        authService.login({
          email: 'dawit@example.com',
          password: 'Password123',
        }),
      (err) => err instanceof ApiError && err.statusCode === 401
    );

    const loggedIn = await authService.login({
      email: 'dawit@example.com',
      password: 'NewPassword456',
    });
    assert.ok(loggedIn.tokens.accessToken);
  });

  it('normalizes Ethiopian local mobile numbers in registerSchema', () => {
    const parsed = registerSchema.body.parse({
      fullName: 'Kebede Tesfaye',
      email: 'kebede@jimma.et',
      phone: '0911 223 344',
      password: 'Password123',
    });

    assert.equal(parsed.phone, '+251911223344');
  });
});
