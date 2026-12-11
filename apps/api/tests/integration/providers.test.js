import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parseEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

const makeEnv = (overrides = {}) =>
  parseEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'integration-test-access-secret-32-chars',
    JWT_REFRESH_SECRET: 'integration-test-refresh-secret-32-chars',
    PROVIDER_CREDENTIALS_KEY: 'provider-encryption-secret-at-least-32-chars',
    BCRYPT_ROUNDS: '4',
    LOG_LEVEL: 'silent',
    ...overrides,
  });

const silentLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

const withAppServer = async (envOverrides, fn) => {
  const repositories = createInMemoryRepositories();
  const app = createApp({
    env: makeEnv(envOverrides),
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

describe('Providers and mock adapter integration', () => {
  it('manages provider connections securely, enforces RBAC, and executes mock lifecycle', async () => {
    await withAppServer({}, async (baseUrl) => {
      const ownerReg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Merchant Owner',
          email: 'merchant@jimma.et',
          password: 'Password123',
        },
      });
      const cashierReg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Desk Cashier',
          email: 'desk@jimma.et',
          password: 'Password123',
        },
      });

      const ownerToken = ownerReg.json.data.tokens.accessToken;
      const cashierToken = cashierReg.json.data.tokens.accessToken;

      const catalog = await requestJson(`${baseUrl}/api/providers/catalog`, {
        token: ownerToken,
      });
      assert.equal(catalog.status, 200);
      assert.equal(catalog.json.data.providers[0].code, 'mock');
      assert.equal(catalog.json.data.providers[0].isSimulated, true);

      const wsCreate = await requestJson(`${baseUrl}/api/workspaces`, {
        method: 'POST',
        token: ownerToken,
        body: { name: 'Jimma Mart', category: 'merchant' },
      });
      const workspaceId = wsCreate.json.data.workspace.id;
      const businessAccountId = wsCreate.json.data.defaultAccount.id;

      await requestJson(`${baseUrl}/api/workspaces/${workspaceId}/members`, {
        method: 'POST',
        token: ownerToken,
        body: { email: 'desk@jimma.et', role: 'cashier' },
      });

      // Forbidden credential keys such as bankPin must be rejected
      const forbiddenPin = await requestJson(
        `${baseUrl}/api/providers/connections`,
        {
          method: 'POST',
          token: ownerToken,
          body: {
            accountId: businessAccountId,
            providerCode: 'mock',
            label: 'Unsafe Attempt',
            credentials: { bankPin: '1234' },
          },
        }
      );
      assert.equal(forbiddenPin.status, 400);

      // Owner connects mock provider with encrypted credentials
      const connCreate = await requestJson(
        `${baseUrl}/api/providers/connections`,
        {
          method: 'POST',
          token: ownerToken,
          body: {
            accountId: businessAccountId,
            providerCode: 'mock',
            label: 'Mock Checkout Sandbox',
            config: {
              merchantLabel: 'Jimma Mart Checkout',
              defaultOutcome: 'pending',
              simulatedBalanceMinor: 120000,
            },
            credentials: {
              sandboxToken: 'sandbox-secret-token-value',
            },
          },
        }
      );
      assert.equal(connCreate.status, 201);
      const connectionId = connCreate.json.data.connection.id;
      assert.equal(connCreate.json.data.connection.isSimulated, true);
      assert.equal(connCreate.json.data.connection.hasCredentials, true);
      assert.deepEqual(connCreate.json.data.connection.credentialKeys, [
        'sandboxToken',
      ]);
      assert.equal(
        connCreate.json.data.connection.encryptedCredentials,
        undefined
      );

      // Cashier can view workspace provider connections but cannot modify or test
      const cashierList = await requestJson(
        `${baseUrl}/api/providers/connections?workspaceId=${workspaceId}`,
        { token: cashierToken }
      );
      assert.equal(cashierList.status, 200);
      assert.equal(cashierList.json.data.connections.length, 1);

      const cashierTest = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}/test`,
        { method: 'POST', token: cashierToken }
      );
      assert.equal(cashierTest.status, 403);

      // Owner tests connection and updates verification status
      const ownerTest = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}/test`,
        { method: 'POST', token: ownerToken }
      );
      assert.equal(ownerTest.status, 200);
      assert.equal(ownerTest.json.data.testResult.ok, true);
      assert.equal(ownerTest.json.data.testResult.simulated, true);
      assert.equal(
        ownerTest.json.data.connection.lastVerificationStatus,
        'reachable'
      );

      // Run mock lifecycle simulation: initiate -> verify -> balance -> refund
      const initiated = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}/simulate`,
        {
          method: 'POST',
          token: cashierToken,
          body: {
            action: 'initiate',
            amountMinor: 4500,
            currency: 'ETB',
            reference: 'REQ-100',
            idempotencyKey: 'idem-check-100',
          },
        }
      );
      assert.equal(initiated.status, 200);
      assert.equal(initiated.json.data.simulated, true);
      const providerRef = initiated.json.data.result.providerReference;

      const verified = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}/simulate`,
        {
          method: 'POST',
          token: cashierToken,
          body: {
            action: 'verify',
            providerReference: providerRef,
            expectedAmountMinor: 4500,
            expectedCurrency: 'ETB',
            forceOutcome: 'succeeded',
          },
        }
      );
      assert.equal(verified.status, 200);
      assert.equal(verified.json.data.result.status, 'succeeded');

      const balance = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}/simulate`,
        {
          method: 'POST',
          token: ownerToken,
          body: { action: 'balance' },
        }
      );
      assert.equal(balance.status, 200);
      assert.equal(balance.json.data.result.availableBalanceMinor, 120000);

      const refunded = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}/simulate`,
        {
          method: 'POST',
          token: ownerToken,
          body: {
            action: 'refund',
            providerReference: providerRef,
            amountMinor: 4500,
          },
        }
      );
      assert.equal(refunded.status, 200);
      assert.equal(refunded.json.data.result.status, 'refunded');

      // Archive connection
      const archived = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}`,
        { method: 'DELETE', token: ownerToken }
      );
      assert.equal(archived.status, 200);

      const afterArchive = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}`,
        { token: ownerToken }
      );
      assert.equal(afterArchive.status, 404);
    });
  });

  it('hides and blocks simulated mock providers when ALLOW_MOCK_PROVIDER is false', async () => {
    await withAppServer({ ALLOW_MOCK_PROVIDER: 'false' }, async (baseUrl) => {
      const reg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Prod User',
          email: 'prod@jimma.et',
          password: 'Password123',
        },
      });
      const token = reg.json.data.tokens.accessToken;
      const personalAccountId = reg.json.data.personalAccount.id;

      const catalog = await requestJson(`${baseUrl}/api/providers/catalog`, {
        token,
      });
      assert.equal(catalog.status, 200);
      assert.equal(
        catalog.json.data.providers.some((item) => item.isSimulated),
        false
      );
      assert.equal(
        catalog.json.data.providers.some((item) => item.code === 'open_payments'),
        true
      );

      const blockedConnect = await requestJson(
        `${baseUrl}/api/providers/connections`,
        {
          method: 'POST',
          token,
          body: {
            accountId: personalAccountId,
            providerCode: 'mock',
            label: 'Blocked Mock',
          },
        }
      );
      assert.equal(blockedConnect.status, 403);
    });
  });
});
