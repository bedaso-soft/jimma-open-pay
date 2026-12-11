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

const requestJson = async (url, { method = 'GET', token, headers = {}, body } = {}) => {
  const mergedHeaders = { ...headers };
  if (token) {
    mergedHeaders.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    mergedHeaders['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    method,
    headers: mergedHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const json = await res.json();
  return { status: res.status, json };
};

const setupMerchantWithMockProvider = async (baseUrl) => {
  const reg = await requestJson(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    body: {
      fullName: 'Jimma Merchant',
      email: 'merchant@jimma.et',
      password: 'Password123',
    },
  });
  const token = reg.json.data.tokens.accessToken;

  const ws = await requestJson(`${baseUrl}/api/workspaces`, {
    method: 'POST',
    token,
    body: { name: 'Jimma Coffee Shop', category: 'merchant' },
  });
  const accountId = ws.json.data.defaultAccount.id;

  const conn = await requestJson(`${baseUrl}/api/providers/connections`, {
    method: 'POST',
    token,
    body: {
      accountId,
      providerCode: 'mock',
      label: 'Mock Checkout Provider',
      config: { defaultOutcome: 'pending' },
    },
  });

  return {
    token,
    accountId,
    workspaceId: ws.json.data.workspace.id,
    connectionId: conn.json.data.connection.id,
  };
};

describe('Payment requests, QR codes, and guest checkout integration', () => {
  it('completes dynamic checkout with guest token scoping and idempotency', async () => {
    await withAppServer(async (baseUrl) => {
      const { token, accountId, connectionId } =
        await setupMerchantWithMockProvider(baseUrl);

      const reqCreate = await requestJson(`${baseUrl}/api/payment-requests`, {
        method: 'POST',
        token,
        body: {
          accountId,
          mode: 'dynamic',
          purpose: 'checkout',
          title: 'Espresso & Bunna Pack',
          amountMinor: 25000,
          currency: 'ETB',
        },
      });
      assert.equal(reqCreate.status, 201);
      const paymentRequest = reqCreate.json.data.paymentRequest;
      assert.equal(paymentRequest.status, 'active');
      assert.ok(paymentRequest.qrPayload.includes(paymentRequest.publicCode));

      // Guest fetches public checkout summary without authentication
      const publicCheckout = await requestJson(
        `${baseUrl}/api/checkout/${paymentRequest.publicCode}`
      );
      assert.equal(publicCheckout.status, 200);
      assert.equal(publicCheckout.json.data.checkout.amountMinor, 25000);
      assert.equal(
        publicCheckout.json.data.checkout.availableProviders.length,
        1
      );

      // Guest initiates payment attempt with Idempotency-Key
      const init1 = await requestJson(
        `${baseUrl}/api/checkout/${paymentRequest.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'guest-idem-1001' },
          body: {
            connectionId,
            payerLabel: 'Walk-in Customer',
          },
        }
      );
      assert.equal(init1.status, 201);
      assert.equal(init1.json.data.attempt.status, 'pending');
      assert.equal(init1.json.data.simulated, true);
      const attemptId = init1.json.data.attempt.id;
      const attemptToken = init1.json.data.attemptAccessToken;

      // Retrying same Idempotency-Key returns same attempt without creating duplicate
      const initReplay = await requestJson(
        `${baseUrl}/api/checkout/${paymentRequest.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'guest-idem-1001' },
          body: { connectionId },
        }
      );
      assert.equal(initReplay.status, 200);
      assert.equal(initReplay.json.data.idempotentReplay, true);
      assert.equal(initReplay.json.data.attempt.id, attemptId);

      // Unauthenticated request without X-Attempt-Token is rejected
      const unauthCheck = await requestJson(
        `${baseUrl}/api/checkout/${paymentRequest.publicCode}/attempts/${attemptId}`
      );
      assert.equal(unauthCheck.status, 401);

      // Guest verifies payment with X-Attempt-Token
      const verified = await requestJson(
        `${baseUrl}/api/checkout/${paymentRequest.publicCode}/attempts/${attemptId}/verify`,
        {
          method: 'POST',
          headers: { 'X-Attempt-Token': attemptToken },
          body: { mockOutcome: 'succeeded' },
        }
      );
      assert.equal(verified.status, 200);
      assert.equal(verified.json.data.attempt.status, 'succeeded');

      // Single-use dynamic request is now completed; new attempts are blocked
      const secondAttempt = await requestJson(
        `${baseUrl}/api/checkout/${paymentRequest.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'guest-idem-1002' },
          body: { connectionId },
        }
      );
      assert.equal(secondAttempt.status, 409);
    });
  });

  it('supports static QR and multi-contribution Care Fund / Iqub flows', async () => {
    await withAppServer(async (baseUrl) => {
      const { token, accountId, connectionId } =
        await setupMerchantWithMockProvider(baseUrl);

      const staticCreate = await requestJson(`${baseUrl}/api/payment-requests`, {
        method: 'POST',
        token,
        body: {
          accountId,
          mode: 'static',
          purpose: 'iqub_pot',
          title: 'Jimma Weekly Iqub Pot',
          targetAmountMinor: 100000,
        },
      });
      assert.equal(staticCreate.status, 201);
      const iqubReq = staticCreate.json.data.paymentRequest;
      assert.equal(iqubReq.allowMultiplePayments, true);

      // Member 1 contributes 10000 minor units
      const p1Init = await requestJson(
        `${baseUrl}/api/checkout/${iqubReq.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'iqub-member-1' },
          body: { connectionId, amountMinor: 10000, payerLabel: 'Member 1' },
        }
      );
      assert.equal(p1Init.status, 201);
      await requestJson(
        `${baseUrl}/api/checkout/${iqubReq.publicCode}/attempts/${p1Init.json.data.attempt.id}/verify`,
        {
          method: 'POST',
          headers: { 'X-Attempt-Token': p1Init.json.data.attemptAccessToken },
          body: { mockOutcome: 'succeeded' },
        }
      );

      // Member 2 contributes 15000 minor units
      const p2Init = await requestJson(
        `${baseUrl}/api/checkout/${iqubReq.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'iqub-member-2' },
          body: { connectionId, amountMinor: 15000, payerLabel: 'Member 2' },
        }
      );
      assert.equal(p2Init.status, 201);
      await requestJson(
        `${baseUrl}/api/checkout/${iqubReq.publicCode}/attempts/${p2Init.json.data.attempt.id}/verify`,
        {
          method: 'POST',
          headers: { 'X-Attempt-Token': p2Init.json.data.attemptAccessToken },
          body: { mockOutcome: 'succeeded' },
        }
      );

      // Merchant views aggregated totals and attempts
      const merchantReq = await requestJson(
        `${baseUrl}/api/payment-requests/${iqubReq.id}`,
        { token }
      );
      assert.equal(merchantReq.status, 200);
      assert.equal(merchantReq.json.data.paymentRequest.status, 'active');
      assert.equal(
        merchantReq.json.data.paymentRequest.collectedAmountMinor,
        25000
      );
      assert.equal(
        merchantReq.json.data.paymentRequest.successfulPaymentCount,
        2
      );

      const attemptsList = await requestJson(
        `${baseUrl}/api/payment-requests/${iqubReq.id}/attempts`,
        { token }
      );
      assert.equal(attemptsList.status, 200);
      assert.equal(attemptsList.json.data.attempts.length, 2);
    });
  });

  it('separates sender payment method from receiver destination with route validation and destination filtering', async () => {
    await withAppServer(async (baseUrl) => {
      const { token, accountId, connectionId: firstConnId } =
        await setupMerchantWithMockProvider(baseUrl);

      const secondConnRes = await requestJson(
        `${baseUrl}/api/providers/connections`,
        {
          method: 'POST',
          token,
          body: {
            accountId,
            providerCode: 'mock',
            label: 'Mock Telebirr Treasury',
            config: { defaultOutcome: 'pending' },
          },
        }
      );
      assert.equal(secondConnRes.status, 201);
      const secondConnId = secondConnRes.json.data.connection.id;

      // Restrict request destinations strictly to secondConnId
      const createReq = await requestJson(`${baseUrl}/api/payment-requests`, {
        method: 'POST',
        token,
        body: {
          accountId,
          mode: 'dynamic',
          purpose: 'checkout',
          title: 'Destination Scoped Roast',
          amountMinor: 50000,
          currency: 'ETB',
          allowedConnectionIds: [secondConnId],
        },
      });
      assert.equal(createReq.status, 201);
      const request = createReq.json.data.paymentRequest;
      assert.deepEqual(request.allowedConnectionIds, [secondConnId]);

      // Checkout advertises decoupled paymentOptions restricted to allowedConnectionIds
      const checkoutRes = await requestJson(
        `${baseUrl}/api/checkout/${request.publicCode}`
      );
      assert.equal(checkoutRes.status, 200);
      const { paymentOptions } = checkoutRes.json.data.checkout;
      assert.equal(paymentOptions.length, 1);
      assert.equal(paymentOptions[0].destinationConnectionId, secondConnId);
      assert.equal(paymentOptions[0].destinationLabel, 'Mock Telebirr Treasury');
      assert.equal(paymentOptions[0].senderProviderCode, 'mock');
      assert.equal(paymentOptions[0].routeType, 'direct');

      // Disallowed receiver destination (firstConnId) is rejected
      const disallowedAttempt = await requestJson(
        `${baseUrl}/api/checkout/${request.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'scoped-disallowed-1' },
          body: {
            senderProviderCode: 'mock',
            destinationConnectionId: firstConnId,
          },
        }
      );
      assert.equal(disallowedAttempt.status, 400);

      // Unsupported cross-provider route is rejected
      const unsupportedCrossProvider = await requestJson(
        `${baseUrl}/api/checkout/${request.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'scoped-cross-1' },
          body: {
            senderProviderCode: 'open_payments',
            destinationConnectionId: secondConnId,
          },
        }
      );
      assert.equal(unsupportedCrossProvider.status, 400);
      assert.match(
        unsupportedCrossProvider.json.message,
        /No supported payment route/i
      );

      // Valid Pattern A route initiates, verifies, and persists decoupled sender/destination in ledger + receipt
      const initRes = await requestJson(
        `${baseUrl}/api/checkout/${request.publicCode}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'scoped-valid-1' },
          body: {
            routeKey: paymentOptions[0].routeKey,
            senderProviderCode: 'mock',
            destinationConnectionId: secondConnId,
            payerLabel: 'Abebe K.',
          },
        }
      );
      assert.equal(initRes.status, 201);
      const { attempt, attemptAccessToken } = initRes.json.data;
      assert.equal(attempt.routeType, 'direct');
      assert.equal(attempt.senderMethod.providerCode, 'mock');
      assert.equal(attempt.destination.connectionId, secondConnId);
      assert.equal(attempt.destination.label, 'Mock Telebirr Treasury');

      const verifyRes = await requestJson(
        `${baseUrl}/api/checkout/${request.publicCode}/attempts/${attempt.id}/verify`,
        {
          method: 'POST',
          headers: { 'X-Attempt-Token': attemptAccessToken },
          body: { mockOutcome: 'succeeded' },
        }
      );
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.json.data.transaction.routeType, 'direct');
      assert.equal(verifyRes.json.data.transaction.senderMethod.providerCode, 'mock');
      assert.equal(
        verifyRes.json.data.transaction.destination.label,
        'Mock Telebirr Treasury'
      );

      const guestReceiptRes = await requestJson(
        `${baseUrl}/api/checkout/${request.publicCode}/attempts/${attempt.id}/receipt`,
        {
          headers: { 'X-Attempt-Token': attemptAccessToken },
        }
      );
      assert.equal(guestReceiptRes.status, 200);
      assert.equal(guestReceiptRes.json.data.receipt.routeType, 'direct');
      assert.equal(
        guestReceiptRes.json.data.receipt.senderMethod.providerCode,
        'mock'
      );
      assert.equal(
        guestReceiptRes.json.data.receipt.destination.label,
        'Mock Telebirr Treasury'
      );
    });
  });
});
