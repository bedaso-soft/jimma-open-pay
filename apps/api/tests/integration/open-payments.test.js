import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { parseEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';
import { computeContentDigest } from '../../src/modules/providers/adapters/open-payments.http.js';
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

const createOpenPaymentsServer = async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const incomingPayments = new Map();
  let baseUrl = '';

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      const jsonBody = rawBody ? JSON.parse(rawBody) : null;
      res.setHeader('content-type', 'application/json');

      if (req.method === 'GET' && req.url === '/merchant') {
        res.end(
          JSON.stringify({
            id: `${baseUrl}/merchant`,
            publicName: 'Jimma Open Wallet',
            authServer: `${baseUrl}/auth`,
            resourceServer: `${baseUrl}/resource`,
            assetCode: 'ETB',
            assetScale: 2,
          })
        );
        return;
      }

      const verifySignature = () => {
        const sigInput = req.headers['signature-input'].replace(/^sig1=/, '');
        const components = /^\(([^)]+)\)/.exec(sigInput)[1]
          .split(/\s+/)
          .map((item) => item.replace(/^"|"$/g, ''));
        if (rawBody) {
          assert.equal(
            req.headers['content-digest'],
            computeContentDigest(rawBody)
          );
        }
        const base = `${components
          .map((c) => {
            if (c === '@method') return `"@method": ${req.method}`;
            if (c === '@target-uri') return `"@target-uri": ${baseUrl}${req.url}`;
            return `"${c}": ${req.headers[c]}`;
          })
          .join('\n')}\n"@signature-params": ${sigInput}`;
        const sig = req.headers.signature.replace(/^sig1=:/, '').replace(/:$/, '');
        assert.equal(
          crypto.verify(
            null,
            Buffer.from(base, 'utf8'),
            publicKey,
            Buffer.from(sig, 'base64')
          ),
          true
        );
      };

      if (req.method === 'POST' && req.url === '/auth') {
        verifySignature();
        res.end(
          JSON.stringify({
            access_token: { value: 'gnap_tok_123' },
          })
        );
        return;
      }

      if (req.method === 'POST' && req.url === '/resource/incoming-payments') {
        verifySignature();
        const id = `${baseUrl}/resource/incoming-payments/op_101`;
        const record = {
          id,
          walletAddress: jsonBody.walletAddress,
          incomingAmount: jsonBody.incomingAmount,
          receivedAmount: { value: '0', assetCode: 'ETB', assetScale: 2 },
          completed: false,
        };
        incomingPayments.set('op_101', record);
        res.statusCode = 201;
        res.end(JSON.stringify(record));
        return;
      }

      if (req.method === 'GET' && req.url === '/resource/incoming-payments/op_101') {
        verifySignature();
        res.end(JSON.stringify(incomingPayments.get('op_101')));
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'not_found' }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  return {
    walletAddress: `${baseUrl}/merchant`,
    keyId: 'jimma-op-key',
    privateKeyPem,
    incomingPayments,
    close: () =>
      new Promise((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
};

const requestJson = async (url, { method = 'GET', token, headers = {}, body } = {}) => {
  const merged = { ...headers };
  if (token) merged.Authorization = `Bearer ${token}`;
  if (body !== undefined) merged['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers: merged,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
};

describe('Open Payments end-to-end checkout integration', () => {
  it('discovers wallet, connects with encrypted key, initiates checkout, and verifies incoming payment', async () => {
    const opServer = await createOpenPaymentsServer();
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

    const apiServer = http.createServer(app);
    await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${apiServer.address().port}`;

    try {
      const reg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Open Payments Merchant',
          email: 'op@jimma.et',
          password: 'Password123',
        },
      });
      const token = reg.json.data.tokens.accessToken;
      const accountId = reg.json.data.personalAccount.id;

      const discovered = await requestJson(
        `${baseUrl}/api/providers/open-payments/discover`,
        {
          method: 'POST',
          token,
          body: { walletAddress: opServer.walletAddress },
        }
      );
      assert.equal(discovered.status, 200);
      assert.equal(discovered.json.data.wallet.assetCode, 'ETB');

      const connRes = await requestJson(`${baseUrl}/api/providers/connections`, {
        method: 'POST',
        token,
        body: {
          accountId,
          providerCode: 'open_payments',
          label: 'Interledger Wallet',
          config: {
            walletAddress: opServer.walletAddress,
            keyId: opServer.keyId,
          },
          credentials: {
            privateKeyPem: opServer.privateKeyPem,
          },
        },
      });
      assert.equal(connRes.status, 201);
      assert.equal(connRes.json.data.connection.isSimulated, false);
      const connectionId = connRes.json.data.connection.id;

      const testConn = await requestJson(
        `${baseUrl}/api/providers/connections/${connectionId}/test`,
        { method: 'POST', token }
      );
      assert.equal(testConn.status, 200);
      assert.equal(testConn.json.data.testResult.ok, true);

      const reqCreate = await requestJson(`${baseUrl}/api/payment-requests`, {
        method: 'POST',
        token,
        body: {
          accountId,
          mode: 'dynamic',
          purpose: 'checkout',
          title: 'Open Payments Order',
          amountMinor: 32000,
          currency: 'ETB',
        },
      });
      assert.equal(reqCreate.status, 201);
      const publicCode = reqCreate.json.data.paymentRequest.publicCode;

      const attemptInit = await requestJson(
        `${baseUrl}/api/checkout/${publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'op-guest-001' },
          body: { connectionId },
        }
      );
      assert.equal(attemptInit.status, 201);
      assert.equal(attemptInit.json.data.simulated, false);
      const attemptId = attemptInit.json.data.attempt.id;
      const attemptToken = attemptInit.json.data.attemptAccessToken;

      const verifyPending = await requestJson(
        `${baseUrl}/api/checkout/${publicCode}/attempts/${attemptId}/verify`,
        {
          method: 'POST',
          headers: { 'X-Attempt-Token': attemptToken },
        }
      );
      assert.equal(verifyPending.status, 200);
      assert.equal(verifyPending.json.data.attempt.status, 'pending');

      // Credit incoming payment on the Open Payments provider server
      const ip = opServer.incomingPayments.get('op_101');
      ip.receivedAmount.value = '32000';
      ip.completed = true;

      const verifyPaid = await requestJson(
        `${baseUrl}/api/checkout/${publicCode}/attempts/${attemptId}/verify`,
        {
          method: 'POST',
          headers: { 'X-Attempt-Token': attemptToken },
        }
      );
      assert.equal(verifyPaid.status, 200);
      assert.equal(verifyPaid.json.data.attempt.status, 'succeeded');
      assert.equal(verifyPaid.json.data.simulated, false);

      const reqCheck = await requestJson(
        `${baseUrl}/api/payment-requests/${reqCreate.json.data.paymentRequest.id}`,
        { token }
      );
      assert.equal(reqCheck.json.data.paymentRequest.status, 'completed');
      assert.equal(
        reqCheck.json.data.paymentRequest.collectedAmountMinor,
        32000
      );
    } finally {
      await opServer.close();
      await new Promise((resolve, reject) => {
        apiServer.closeAllConnections?.();
        apiServer.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});
