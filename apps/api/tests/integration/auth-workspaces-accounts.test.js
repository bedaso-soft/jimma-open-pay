import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parseEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  PORT: '5000',
  MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
  CLIENT_URL: 'http://localhost:5173',
  JWT_SECRET: 'integration-test-access-secret-32-chars',
  JWT_REFRESH_SECRET: 'integration-test-refresh-secret-32-chars',
  BCRYPT_ROUNDS: '4',
  LOG_LEVEL: 'silent',
});

const silentLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

const withAppServer = async (fn) => {
  const repositories = createInMemoryRepositories();
  const app = createApp({
    env: testEnv,
    getDatabaseStatus: () => 'connected',
    isDatabaseReady: () => true,
    logger: silentLogger,
    rateLimitOptions: { windowMs: 60_000, max: 500 },
    authRateLimitOptions: { windowMs: 60_000, max: 100 },
    repositories,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.closeAllConnections?.();
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
};

const requestJson = async (url, { method = 'GET', token, body } = {}) => {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const json = await res.json();
  return { status: res.status, json };
};

describe('Auth, accounts, workspaces, and memberships integration', () => {
  it('supports registration, login, token refresh rotation, profile update, and logout', async () => {
    await withAppServer(async (baseUrl) => {
      const reg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Beda Merchant',
          email: 'beda@jimma.et',
          phone: '+251911223344',
          password: 'Password123',
        },
      });

      assert.equal(reg.status, 201);
      assert.equal(reg.json.success, true);
      assert.equal(reg.json.data.user.email, 'beda@jimma.et');
      assert.equal(reg.json.data.user.passwordHash, undefined);
      assert.equal(reg.json.data.personalAccount.type, 'personal');
      assert.equal(reg.json.data.personalAccount.defaultCurrency, 'ETB');

      const accessToken = reg.json.data.tokens.accessToken;
      const refreshToken = reg.json.data.tokens.refreshToken;

      const me = await requestJson(`${baseUrl}/api/auth/me`, {
        token: accessToken,
      });
      assert.equal(me.status, 200);
      assert.equal(me.json.data.user.email, 'beda@jimma.et');

      const updatedProfile = await requestJson(`${baseUrl}/api/users/me`, {
        method: 'PATCH',
        token: accessToken,
        body: { fullName: 'Beda Updated' },
      });
      assert.equal(updatedProfile.status, 200);
      assert.equal(updatedProfile.json.data.user.fullName, 'Beda Updated');

      const refreshed = await requestJson(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        body: { refreshToken },
      });
      assert.equal(refreshed.status, 200);
      assert.notEqual(refreshed.json.data.tokens.refreshToken, refreshToken);

      // Logout revokes the current refresh session
      const loggedOut = await requestJson(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        body: { refreshToken: refreshed.json.data.tokens.refreshToken },
      });
      assert.equal(loggedOut.status, 200);

      const refreshAfterLogout = await requestJson(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        body: { refreshToken: refreshed.json.data.tokens.refreshToken },
      });
      assert.equal(refreshAfterLogout.status, 401);
    });
  });

  it('enforces tenant isolation, workspace creation, RBAC roles, and accounts listing', async () => {
    await withAppServer(async (baseUrl) => {
      const ownerReg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Owner Merchant',
          email: 'owner@jimma.et',
          password: 'Password123',
        },
      });
      const staffReg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Cashier Staff',
          email: 'cashier@jimma.et',
          password: 'Password123',
        },
      });

      const ownerToken = ownerReg.json.data.tokens.accessToken;
      const staffToken = staffReg.json.data.tokens.accessToken;
      const ownerPersonalAccountId = ownerReg.json.data.personalAccount.id;

      // Staff cannot access Owner's personal account
      const forbiddenPersonal = await requestJson(
        `${baseUrl}/api/accounts/${ownerPersonalAccountId}`,
        { token: staffToken }
      );
      assert.equal(forbiddenPersonal.status, 403);

      // Owner creates a business workspace
      const wsCreate = await requestJson(`${baseUrl}/api/workspaces`, {
        method: 'POST',
        token: ownerToken,
        body: {
          name: 'Jimma Specialty Coffee',
          category: 'merchant',
          description: 'Main shop collection workspace',
        },
      });
      assert.equal(wsCreate.status, 201);
      const workspaceId = wsCreate.json.data.workspace.id;
      assert.equal(wsCreate.json.data.membership.role, 'owner');
      assert.equal(wsCreate.json.data.defaultAccount.type, 'business');

      // Staff cannot access workspace before being added
      const forbiddenWs = await requestJson(
        `${baseUrl}/api/workspaces/${workspaceId}`,
        { token: staffToken }
      );
      assert.equal(forbiddenWs.status, 403);

      // Owner adds staff as cashier
      const addCashier = await requestJson(
        `${baseUrl}/api/workspaces/${workspaceId}/members`,
        {
          method: 'POST',
          token: ownerToken,
          body: { email: 'cashier@jimma.et', role: 'cashier' },
        }
      );
      assert.equal(addCashier.status, 201);
      const staffMembershipId = addCashier.json.data.member.id;

      // Cashier can read workspace and workspace accounts
      const staffGetWs = await requestJson(
        `${baseUrl}/api/workspaces/${workspaceId}`,
        { token: staffToken }
      );
      assert.equal(staffGetWs.status, 200);
      assert.equal(staffGetWs.json.data.membership.role, 'cashier');

      const staffGetAccounts = await requestJson(
        `${baseUrl}/api/workspaces/${workspaceId}/accounts`,
        { token: staffToken }
      );
      assert.equal(staffGetAccounts.status, 200);
      assert.equal(staffGetAccounts.json.data.accounts.length, 1);

      // Cashier cannot update workspace or create new business accounts
      const cashierUpdateWs = await requestJson(
        `${baseUrl}/api/workspaces/${workspaceId}`,
        {
          method: 'PATCH',
          token: staffToken,
          body: { name: 'Hijacked Name' },
        }
      );
      assert.equal(cashierUpdateWs.status, 403);

      const cashierCreateAccount = await requestJson(
        `${baseUrl}/api/workspaces/${workspaceId}/accounts`,
        {
          method: 'POST',
          token: staffToken,
          body: { name: 'Unauthorized Till' },
        }
      );
      assert.equal(cashierCreateAccount.status, 403);

      // Owner creates a second collection account and updates cashier to admin
      const ownerCreateAccount = await requestJson(
        `${baseUrl}/api/workspaces/${workspaceId}/accounts`,
        {
          method: 'POST',
          token: ownerToken,
          body: { name: 'Counter 2 Till', description: 'Second POS desk' },
        }
      );
      assert.equal(ownerCreateAccount.status, 201);

      const promote = await requestJson(
        `${baseUrl}/api/workspaces/${workspaceId}/members/${staffMembershipId}`,
        {
          method: 'PATCH',
          token: ownerToken,
          body: { role: 'admin' },
        }
      );
      assert.equal(promote.status, 200);
      assert.equal(promote.json.data.member.role, 'admin');

      // Unified accounts listing returns 1 personal + 2 business accounts for owner
      const ownerAccounts = await requestJson(`${baseUrl}/api/accounts`, {
        token: ownerToken,
      });
      assert.equal(ownerAccounts.status, 200);
      assert.equal(ownerAccounts.json.data.businessAccounts.length, 2);
      assert.equal(ownerAccounts.json.data.accounts.length, 3);
    });
  });
});
