import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { parseEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

const buildTestEnv = (overrides = {}) =>
  parseEnv({
    NODE_ENV: 'test',
    PORT: '5000',
    MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'integration-test-access-secret-32-chars',
    JWT_REFRESH_SECRET: 'integration-test-refresh-secret-32-chars',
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

const withMockChapaServer = async (fn) => {
  const txStore = new Map();

  const server = http.createServer(async (req, res) => {
    const auth = req.headers.authorization;
    if (auth !== 'Bearer CHASECK_TEST_1234567890') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'failed', message: 'Invalid secret key' }));
      return;
    }

    if (req.method === 'GET' && req.url === '/v1/banks') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'success',
          message: 'Banks retrieved',
          data: [
            { id: 1, name: 'Commercial Bank of Ethiopia (CBE)' },
            { id: 2, name: 'telebirr' },
          ],
        })
      );
      return;
    }

    if (req.method === 'POST' && req.url === '/v1/transaction/initialize') {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      txStore.set(body.tx_ref, {
        tx_ref: body.tx_ref,
        amount: body.amount,
        currency: body.currency,
        status: 'success',
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'success',
          message: 'Hosted Link',
          data: {
            checkout_url: `https://checkout.chapa.co/checkout/payment/${body.tx_ref}`,
          },
        })
      );
      return;
    }

    if (req.method === 'GET' && req.url?.startsWith('/v1/transaction/verify/')) {
      const txRef = decodeURIComponent(req.url.replace('/v1/transaction/verify/', ''));
      const record = txStore.get(txRef);
      if (!record) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'failed', message: 'Transaction not found' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'success',
          message: 'Payment details',
          data: {
            tx_ref: record.tx_ref,
            amount: record.amount,
            currency: record.currency,
            status: record.status,
            created_at: new Date().toISOString(),
          },
        })
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'failed', message: 'Not found' }));
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.closeAllConnections?.();
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
};

const withAppServer = async (envOverrides, fn) => {
  const repositories = createInMemoryRepositories();
  const app = createApp({
    env: buildTestEnv(envOverrides),
    getDatabaseStatus: () => 'connected',
    isDatabaseReady: () => true,
    logger: silentLogger,
    rateLimitOptions: { windowMs: 60_000, max: 500 },
    authRateLimitOptions: { windowMs: 60_000, max: 100 },
    repositories,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.closeAllConnections?.();
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
};

const requestJson = async (url, { method = 'GET', token, headers = {}, body } = {}) => {
  const mergedHeaders = { ...headers };
  if (token) {
    mergedHeaders.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined && typeof body !== 'string') {
    mergedHeaders['Content-Type'] = 'application/json';
  } else if (typeof body === 'string' && !mergedHeaders['Content-Type']) {
    mergedHeaders['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    method,
    headers: mergedHeaders,
    body:
      body === undefined
        ? undefined
        : typeof body === 'string'
          ? body
          : JSON.stringify(body),
  });

  const json = await res.json();
  return { status: res.status, json };
};

const setupMerchant = async (baseUrl) => {
  const reg = await requestJson(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      fullName: 'Abebech Coffee',
      email: 'abebech@jimma.et',
      password: 'Password123',
    },
  });
  const token = reg.json.data.tokens.accessToken;
  const ws = await requestJson(`${baseUrl}/api/workspaces`, {
    method: 'POST',
    token,
    body: { name: 'Abebech Roastery', category: 'merchant' },
  });
  return {
    token,
    accountId: ws.json.data.defaultAccount.id,
  };
};

describe('Ethiopian local provider adapters (Chapa, CBE, Telebirr)', () => {
  it('connects Chapa gateway, settles Telebirr-via-Chapa route with signed HMAC webhooks, and rejects forged signatures without replay poisoning', async () => {
    await withMockChapaServer(async (chapaBaseUrl) => {
      await withAppServer({}, async (baseUrl) => {
        const { token, accountId } = await setupMerchant(baseUrl);
        const webhookSecret = 'chapa_whsec_test_123456';

        const createConn = await requestJson(
          `${baseUrl}/api/providers/connections`,
          {
            method: 'POST',
            token,
            body: {
              accountId,
              providerCode: 'chapa',
              label: 'Chapa Live Settlement',
              config: { apiBaseUrl: chapaBaseUrl },
              credentials: {
                secretKey: 'CHASECK_TEST_1234567890',
                webhookSecret,
              },
            },
          }
        );
        assert.equal(createConn.status, 201);
        const chapaConnId = createConn.json.data.connection.id;
        assert.equal(createConn.json.data.connection.isSimulated, false);
        assert.equal(
          JSON.stringify(createConn.json).includes('CHASECK_TEST_1234567890'),
          false
        );

        const testRes = await requestJson(
          `${baseUrl}/api/providers/connections/${chapaConnId}/test`,
          { method: 'POST', token }
        );
        assert.equal(testRes.status, 200);
        assert.equal(testRes.json.data.testResult.ok, true);
        assert.equal(testRes.json.data.testResult.simulated, false);

        const reqRes = await requestJson(`${baseUrl}/api/payment-requests`, {
          method: 'POST',
          token,
          body: {
            accountId,
            mode: 'dynamic',
            purpose: 'checkout',
            title: '2kg Jimma Washed Beans',
            amountMinor: 125050,
            currency: 'ETB',
            allowedConnectionIds: [chapaConnId],
          },
        });
        assert.equal(reqRes.status, 201);
        const paymentRequest = reqRes.json.data.paymentRequest;

        const checkoutRes = await requestJson(
          `${baseUrl}/api/checkout/${paymentRequest.publicCode}`
        );
        assert.equal(checkoutRes.status, 200);
        const { paymentOptions } = checkoutRes.json.data.checkout;
        assert.ok(
          paymentOptions.some(
            (opt) =>
              opt.senderProviderCode === 'telebirr' &&
              opt.destinationConnectionId === chapaConnId &&
              opt.routeType === 'chapa_gateway'
          )
        );
        assert.ok(
          paymentOptions.some(
            (opt) =>
              opt.senderProviderCode === 'cbe' &&
              opt.destinationConnectionId === chapaConnId &&
              opt.routeType === 'chapa_gateway'
          )
        );

        // Sender picks Telebirr wallet routed via merchant's Chapa connection
        const initRes = await requestJson(
          `${baseUrl}/api/checkout/${paymentRequest.publicCode}/attempts`,
          {
            method: 'POST',
            headers: { 'Idempotency-Key': 'chapa-telebirr-1' },
            body: {
              senderProviderCode: 'telebirr',
              destinationConnectionId: chapaConnId,
            },
          }
        );
        assert.equal(initRes.status, 201);
        const { attempt } = initRes.json.data;
        assert.equal(attempt.routeType, 'chapa_gateway');
        assert.equal(attempt.senderMethod.providerCode, 'telebirr');
        assert.equal(attempt.destination.providerCode, 'chapa');
        assert.match(attempt.checkoutUrl, /^https:\/\/checkout\.chapa\.co/);

        const rawWebhookBody = JSON.stringify({
          eventId: 'evt_chapa_legit_1',
          event: 'charge.success',
          tx_ref: attempt.providerReference,
          status: 'success',
          amount: '1250.50',
          currency: 'ETB',
        });

        // Forged webhook must fail 401 and must NOT consume eventId
        const forgedWebhook = await requestJson(
          `${baseUrl}/api/webhooks/chapa`,
          {
            method: 'POST',
            headers: { 'x-chapa-signature': 'deadbeef' },
            body: rawWebhookBody,
          }
        );
        assert.equal(forgedWebhook.status, 401);

        // Legitimate HMAC-SHA256 signed webhook succeeds and settles ledger + receipt
        const validSig = crypto
          .createHmac('sha256', webhookSecret)
          .update(rawWebhookBody)
          .digest('hex');

        const signedWebhook = await requestJson(
          `${baseUrl}/api/webhooks/chapa`,
          {
            method: 'POST',
            headers: { 'x-chapa-signature': validSig },
            body: rawWebhookBody,
          }
        );
        assert.equal(signedWebhook.status, 200);
        assert.equal(signedWebhook.json.data.deduplicated, false);
        assert.equal(signedWebhook.json.data.transaction.routeType, 'chapa_gateway');
        assert.equal(
          signedWebhook.json.data.transaction.senderMethod.providerCode,
          'telebirr'
        );
        assert.equal(
          signedWebhook.json.data.transaction.destination.providerCode,
          'chapa'
        );
        assert.equal(signedWebhook.json.data.receipt.amountMinor, 125050);
      });
    });
  });

  it('connects CBE and Telebirr sandboxes with signed webhooks and hides simulated providers when ALLOW_MOCK_PROVIDER is false', async () => {
    await withAppServer({}, async (baseUrl) => {
      const { token, accountId } = await setupMerchant(baseUrl);
      const cbeSecret = 'cbe_wh_secret_12345';

      const cbeConn = await requestJson(`${baseUrl}/api/providers/connections`, {
        method: 'POST',
        token,
        body: {
          accountId,
          providerCode: 'cbe',
          label: 'CBE Commercial Account',
          config: {
            accountNumber: '1000123456789',
            accountHolderName: 'Abebech Roastery PLC',
          },
          credentials: { webhookSecret: cbeSecret },
        },
      });
      assert.equal(cbeConn.status, 201);
      assert.equal(cbeConn.json.data.connection.isSimulated, true);

      const telebirrConn = await requestJson(
        `${baseUrl}/api/providers/connections`,
        {
          method: 'POST',
          token,
          body: {
            accountId,
            providerCode: 'telebirr',
            label: 'Telebirr Store Till',
            config: {
              merchantShortCode: '884422',
              merchantName: 'Abebech Roastery',
              receivePhoneNumber: '0911223344',
            },
          },
        }
      );
      assert.equal(telebirrConn.status, 201);

      const reqRes = await requestJson(`${baseUrl}/api/payment-requests`, {
        method: 'POST',
        token,
        body: {
          accountId,
          mode: 'dynamic',
          purpose: 'checkout',
          title: 'Local Direct Payment',
          amountMinor: 50000,
          currency: 'ETB',
          allowedConnectionIds: [cbeConn.json.data.connection.id],
        },
      });
      assert.equal(reqRes.status, 201);

      // Telebirr sender cannot directly settle into CBE connection without gateway
      const badRoute = await requestJson(
        `${baseUrl}/api/checkout/${reqRes.json.data.paymentRequest.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'cbe-bad-cross-1' },
          body: {
            senderProviderCode: 'telebirr',
            destinationConnectionId: cbeConn.json.data.connection.id,
          },
        }
      );
      assert.equal(badRoute.status, 400);

      // Direct CBE -> CBE initiation produces bank transfer instructions
      const initCbe = await requestJson(
        `${baseUrl}/api/checkout/${reqRes.json.data.paymentRequest.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'cbe-direct-1' },
          body: {
            senderProviderCode: 'cbe',
            destinationConnectionId: cbeConn.json.data.connection.id,
          },
        }
      );
      assert.equal(initCbe.status, 201);
      assert.match(initCbe.json.data.attempt.instructions, /1000123456789/);

      const cbePayload = JSON.stringify({
        eventId: 'evt_cbe_1',
        providerReference: initCbe.json.data.attempt.providerReference,
        eventType: 'bank.transfer.settled',
        status: 'succeeded',
        amountMinor: 50000,
        currency: 'ETB',
      });
      const cbeSig = crypto
        .createHmac('sha256', cbeSecret)
        .update(cbePayload)
        .digest('hex');

      const webhookOk = await requestJson(`${baseUrl}/api/webhooks/cbe`, {
        method: 'POST',
        headers: { 'x-cbe-signature': cbeSig },
        body: cbePayload,
      });
      assert.equal(webhookOk.status, 200);
      assert.equal(webhookOk.json.data.transaction.status, 'verified');
    });

    await withAppServer({ ALLOW_MOCK_PROVIDER: 'false' }, async (baseUrl) => {
      const { token } = await setupMerchant(baseUrl);
      const catalog = await requestJson(`${baseUrl}/api/providers/catalog`, {
        token,
      });
      assert.equal(catalog.status, 200);
      const codes = catalog.json.data.providers.map((p) => p.code);
      assert.ok(codes.includes('open_payments'));
      assert.ok(codes.includes('chapa'));
      assert.equal(codes.includes('mock'), false);
      assert.equal(codes.includes('cbe'), false);
      assert.equal(codes.includes('telebirr'), false);
    });
  });
});
