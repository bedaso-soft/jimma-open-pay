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

describe('Transactions, receipts, webhooks, and reconciliation integration', () => {
  it('generates transaction and scoped guest receipt on verification, deduplicates webhooks, and reconciles', async () => {
    await withAppServer(async (baseUrl) => {
      const ownerReg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Merchant Owner',
          email: 'owner@jimma.et',
          password: 'Password123',
        },
      });
      const cashierReg = await requestJson(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        body: {
          fullName: 'Cashier Member',
          email: 'cashier@jimma.et',
          password: 'Password123',
        },
      });

      const ownerToken = ownerReg.json.data.tokens.accessToken;
      const cashierToken = cashierReg.json.data.tokens.accessToken;

      const ws = await requestJson(`${baseUrl}/api/workspaces`, {
        method: 'POST',
        token: ownerToken,
        body: { name: 'Jimma Roast', category: 'merchant' },
      });
      const workspaceId = ws.json.data.workspace.id;
      const accountId = ws.json.data.defaultAccount.id;

      await requestJson(`${baseUrl}/api/workspaces/${workspaceId}/members`, {
        method: 'POST',
        token: ownerToken,
        body: { email: 'cashier@jimma.et', role: 'cashier' },
      });

      const conn = await requestJson(`${baseUrl}/api/providers/connections`, {
        method: 'POST',
        token: ownerToken,
        body: {
          accountId,
          providerCode: 'mock',
          label: 'Mock Sandbox',
          config: { defaultOutcome: 'pending' },
        },
      });
      const connectionId = conn.json.data.connection.id;

      // 1) Dynamic checkout verified via API -> produces Transaction + Guest Receipt
      const req1 = await requestJson(`${baseUrl}/api/payment-requests`, {
        method: 'POST',
        token: ownerToken,
        body: {
          accountId,
          mode: 'dynamic',
          purpose: 'checkout',
          title: 'Order #1',
          amountMinor: 15000,
        },
      });
      const code1 = req1.json.data.paymentRequest.publicCode;

      const init1 = await requestJson(
        `${baseUrl}/api/checkout/${code1}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'tx-flow-1' },
          body: { connectionId, payerLabel: 'Guest One' },
        }
      );
      const attempt1Id = init1.json.data.attempt.id;
      const attempt1Token = init1.json.data.attemptAccessToken;

      // Receipt not issued before verification
      const preReceipt = await requestJson(
        `${baseUrl}/api/checkout/${code1}/attempts/${attempt1Id}/receipt`,
        { headers: { 'X-Attempt-Token': attempt1Token } }
      );
      assert.equal(preReceipt.status, 409);

      const verified1 = await requestJson(
        `${baseUrl}/api/checkout/${code1}/attempts/${attempt1Id}/verify`,
        {
          method: 'POST',
          headers: { 'X-Attempt-Token': attempt1Token },
          body: { mockOutcome: 'succeeded' },
        }
      );
      assert.equal(verified1.status, 200);
      assert.ok(verified1.json.data.transaction.id);
      assert.match(verified1.json.data.receipt.receiptNumber, /^JOP-RCP-/);

      const guestReceipt = await requestJson(
        `${baseUrl}/api/checkout/${code1}/attempts/${attempt1Id}/receipt`,
        { headers: { 'X-Attempt-Token': attempt1Token } }
      );
      assert.equal(guestReceipt.status, 200);
      assert.equal(guestReceipt.json.data.receipt.amountMinor, 15000);
      assert.equal(guestReceipt.json.data.receipt.ownerUserId, undefined);

      // 2) Static QR payment settled via Webhook + deduplicated on replay
      const req2 = await requestJson(`${baseUrl}/api/payment-requests`, {
        method: 'POST',
        token: ownerToken,
        body: {
          accountId,
          mode: 'static',
          purpose: 'care_fund',
          title: 'Community Care Fund',
        },
      });
      const code2 = req2.json.data.paymentRequest.publicCode;

      const init2 = await requestJson(
        `${baseUrl}/api/checkout/${code2}/attempts`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': 'wh-flow-2' },
          body: { connectionId, amountMinor: 20000, payerLabel: 'Donor A' },
        }
      );
      const providerRef2 = init2.json.data.attempt.providerReference;

      const webhook1 = await requestJson(`${baseUrl}/api/webhooks/mock`, {
        method: 'POST',
        body: {
          eventId: 'evt_mock_001',
          providerReference: providerRef2,
          eventType: 'payment.succeeded',
          status: 'succeeded',
          amountMinor: 20000,
          currency: 'ETB',
        },
      });
      assert.equal(webhook1.status, 200);
      assert.equal(webhook1.json.data.deduplicated, false);
      assert.equal(webhook1.json.data.event.processingStatus, 'processed');
      assert.equal(
        webhook1.json.data.transaction.verificationSource,
        'webhook'
      );

      // Replaying the exact same eventId deduplicates safely
      const webhookReplay = await requestJson(`${baseUrl}/api/webhooks/mock`, {
        method: 'POST',
        body: {
          eventId: 'evt_mock_001',
          providerReference: providerRef2,
          eventType: 'payment.succeeded',
          status: 'succeeded',
          amountMinor: 20000,
          currency: 'ETB',
        },
      });
      assert.equal(webhookReplay.status, 200);
      assert.equal(webhookReplay.json.data.deduplicated, true);

      // List transactions and receipts as merchant
      const txList = await requestJson(
        `${baseUrl}/api/transactions?workspaceId=${workspaceId}`,
        { token: ownerToken }
      );
      assert.equal(txList.status, 200);
      assert.equal(txList.json.data.transactions.length, 2);

      const rcList = await requestJson(
        `${baseUrl}/api/receipts?workspaceId=${workspaceId}`,
        { token: ownerToken }
      );
      assert.equal(rcList.status, 200);
      assert.equal(rcList.json.data.receipts.length, 2);

      const whList = await requestJson(
        `${baseUrl}/api/webhooks/events?workspaceId=${workspaceId}`,
        { token: ownerToken }
      );
      assert.equal(whList.status, 200);
      assert.equal(whList.json.data.events.length, 1);

      // 3) Reconciliation: cashier is forbidden (403); owner runs provider_check
      const cashierRecon = await requestJson(
        `${baseUrl}/api/reconciliation/runs`,
        {
          method: 'POST',
          token: cashierToken,
          body: { accountId, mode: 'provider_check' },
        }
      );
      assert.equal(cashierRecon.status, 403);

      const ownerRecon = await requestJson(
        `${baseUrl}/api/reconciliation/runs`,
        {
          method: 'POST',
          token: ownerToken,
          body: { accountId, mode: 'provider_check' },
        }
      );
      assert.equal(ownerRecon.status, 201);
      assert.equal(ownerRecon.json.data.run.summary.matched, 2);
      assert.equal(ownerRecon.json.data.run.summary.needsInvestigation, 0);

      // 4) CSV Statement Import detects matches, amount mismatches, and missing ledger records, then resolves with audit log
      const [firstTx, secondTx] = txList.json.data.transactions;
      const csvText = [
        'tx_ref,amountMinor,currency,status',
        `${firstTx.providerReference},${firstTx.amountMinor},ETB,success`,
        `${secondTx.providerReference},${secondTx.amountMinor + 500},ETB,success`,
        'mock_external_only_999,15000,ETB,success',
      ].join('\n');

      const csvRecon = await requestJson(
        `${baseUrl}/api/reconciliation/runs`,
        {
          method: 'POST',
          token: ownerToken,
          body: {
            accountId,
            mode: 'statement_import',
            providerCode: 'mock',
            csvText,
          },
        }
      );
      assert.equal(csvRecon.status, 201);
      const csvRun = csvRecon.json.data.run;
      assert.equal(csvRun.summary.matched, 1);
      assert.equal(csvRun.summary.amountMismatches, 1);
      assert.equal(csvRun.summary.missingInLedger, 1);
      assert.equal(csvRun.summary.needsInvestigation, 2);

      const mismatchItem = csvRun.items.find(
        (item) => item.classification === 'amount_mismatch'
      );
      assert.ok(mismatchItem);

      const resolvedRes = await requestJson(
        `${baseUrl}/api/reconciliation/runs/${csvRun.id}/items/${mismatchItem.itemId}`,
        {
          method: 'PATCH',
          token: ownerToken,
          body: {
            resolutionStatus: 'resolved',
            resolutionNote: 'Confirmed provider fee deduction on statement',
          },
        }
      );
      assert.equal(resolvedRes.status, 200);
      assert.equal(resolvedRes.json.data.run.summary.needsInvestigation, 1);

      const auditRes = await requestJson(
        `${baseUrl}/api/audit-logs?accountId=${accountId}`,
        { token: ownerToken }
      );
      assert.equal(auditRes.status, 200);
      assert.ok(
        auditRes.json.data.events.some(
          (evt) => evt.action === 'reconciliation.item_resolved'
        )
      );

      // 5) Refunds: cashier is forbidden (403); owner can partially then fully refund verified transactions
      const cashierRefund = await requestJson(
        `${baseUrl}/api/transactions/${firstTx.id}/refund`,
        {
          method: 'POST',
          token: cashierToken,
          body: { reason: 'Unauthorized attempt' },
        }
      );
      assert.equal(cashierRefund.status, 403);

      const partialRefund = await requestJson(
        `${baseUrl}/api/transactions/${firstTx.id}/refund`,
        {
          method: 'POST',
          token: ownerToken,
          body: { amountMinor: 5000, reason: 'Partial adjustment' },
        }
      );
      assert.equal(partialRefund.status, 200);
      assert.equal(partialRefund.json.data.transaction.status, 'verified');
      assert.equal(
        partialRefund.json.data.transaction.refundedAmountMinor,
        5000
      );

      const overRefund = await requestJson(
        `${baseUrl}/api/transactions/${firstTx.id}/refund`,
        {
          method: 'POST',
          token: ownerToken,
          body: { amountMinor: firstTx.amountMinor },
        }
      );
      assert.equal(overRefund.status, 400);

      const remainingRefund = await requestJson(
        `${baseUrl}/api/transactions/${firstTx.id}/refund`,
        {
          method: 'POST',
          token: ownerToken,
          body: { reason: 'Full refund balance' },
        }
      );
      assert.equal(remainingRefund.status, 200);
      assert.equal(remainingRefund.json.data.transaction.status, 'refunded');
      assert.equal(
        remainingRefund.json.data.transaction.refundedAmountMinor,
        firstTx.amountMinor
      );
      assert.equal(remainingRefund.json.data.transaction.refunds.length, 2);

      const duplicateRefund = await requestJson(
        `${baseUrl}/api/transactions/${firstTx.id}/refund`,
        {
          method: 'POST',
          token: ownerToken,
          body: {},
        }
      );
      assert.equal(duplicateRefund.status, 409);

      const refundAuditRes = await requestJson(
        `${baseUrl}/api/audit-logs?accountId=${accountId}`,
        { token: ownerToken }
      );
      assert.ok(
        refundAuditRes.json.data.events.some(
          (evt) => evt.action === 'transaction.refunded'
        )
      );
    });
  });
});
