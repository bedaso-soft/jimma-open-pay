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
  PROVIDER_CREDENTIALS_KEY: 'provider-encryption-secret-at-least-32-chars',
  BCRYPT_ROUNDS: '4',
  LOG_LEVEL: 'silent',
});

const silentLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

const withAppServer = async (options, fn) => {
  const repositories = createInMemoryRepositories();
  const app = createApp({
    env: testEnv,
    getDatabaseStatus: () => 'connected',
    isDatabaseReady: () => true,
    logger: silentLogger,
    rateLimitOptions: { windowMs: 60_000, max: 500 },
    authRateLimitOptions: { windowMs: 60_000, max: 100 },
    repositories,
    ...options,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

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
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
};

describe('Audit logs and endpoint-specific rate limiting integration', () => {
  it('persists tenant-isolated audit logs across auth, workspace, provider, and reconciliation actions', async () => {
    await withAppServer({}, async (baseUrl) => {
      const ownerReg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Audit Owner',
          email: 'audit-owner@jimma.et',
          password: 'Password123',
        },
      });
      const cashierReg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Audit Cashier',
          email: 'audit-cashier@jimma.et',
          password: 'Password123',
        },
      });

      const ownerToken = ownerReg.json.data.tokens.accessToken;
      const cashierToken = cashierReg.json.data.tokens.accessToken;

      const ws = await requestJson(`${baseUrl}/api/workspaces`, {
        method: 'POST',
        token: ownerToken,
        body: { name: 'Audit Cafe', category: 'merchant' },
      });
      const workspaceId = ws.json.data.workspace.id;
      const accountId = ws.json.data.defaultAccount.id;

      await requestJson(`${baseUrl}/api/workspaces/${workspaceId}/members`, {
        method: 'POST',
        token: ownerToken,
        body: { email: 'audit-cashier@jimma.et', role: 'cashier' },
      });

      await requestJson(`${baseUrl}/api/providers/connections`, {
        method: 'POST',
        token: ownerToken,
        body: {
          accountId,
          providerCode: 'mock',
          label: 'Audit Mock',
        },
      });

      await requestJson(`${baseUrl}/api/reconciliation/runs`, {
        method: 'POST',
        token: ownerToken,
        body: { accountId, mode: 'provider_check' },
      });

      const cashierLogs = await requestJson(
        `${baseUrl}/api/audit-logs?workspaceId=${workspaceId}`,
        { token: cashierToken }
      );
      assert.equal(cashierLogs.status, 403);

      const wsLogs = await requestJson(
        `${baseUrl}/api/audit-logs?workspaceId=${workspaceId}`,
        { token: ownerToken }
      );
      assert.equal(wsLogs.status, 200);
      const actions = wsLogs.json.data.events.map((item) => item.action);
      assert.ok(actions.includes('workspace.created'));
      assert.ok(actions.includes('membership.added'));
      assert.ok(actions.includes('provider.connection_created'));
      assert.ok(actions.includes('reconciliation.run_created'));
    });
  });

  it('enforces dedicated rate limit on /api/checkout endpoints', async () => {
    await withAppServer(
      {
        checkoutRateLimitOptions: { windowMs: 60_000, max: 2 },
      },
      async (baseUrl) => {
        const r1 = await requestJson(`${baseUrl}/api/checkout/jop_missing_1`);
        const r2 = await requestJson(`${baseUrl}/api/checkout/jop_missing_2`);
        const r3 = await requestJson(`${baseUrl}/api/checkout/jop_missing_3`);

        assert.equal(r1.status, 404);
        assert.equal(r2.status, 404);
        assert.equal(r3.status, 429);
        assert.equal(r3.json.success, false);
        assert.ok(r3.json.requestId);
      }
    );
  });
});
