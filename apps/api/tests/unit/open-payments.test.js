import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import ApiError from '../../src/utils/ApiError.js';
import {
  computeContentDigest,
  signHttpRequest,
} from '../../src/modules/providers/adapters/open-payments.http.js';
import {
  createOpenPaymentsAdapter,
  normalizeWalletAddressUrl,
} from '../../src/modules/providers/adapters/open-payments.adapter.js';
import { assertAdapterCapability } from '../../src/modules/providers/adapters/provider-adapter.interface.js';

const createSignedOpenPaymentsTestServer = async ({ assetCode = 'ETB' } = {}) => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const keyId = 'jimma-test-key-1';

  const incomingPayments = new Map();
  let baseUrl = '';

  const verifyRfc9421Signature = (req, rawBody) => {
    const sigInput = req.headers['signature-input'];
    const sigHeader = req.headers.signature;
    assert.ok(sigInput, 'Missing Signature-Input header');
    assert.ok(sigHeader, 'Missing Signature header');

    const paramsPart = sigInput.replace(/^sig1=/, '');
    const match = /^\(([^)]+)\)/.exec(paramsPart);
    assert.ok(match, 'Malformed Signature-Input');
    const components = match[1]
      .split(/\s+/)
      .map((item) => item.replace(/^"|"$/g, ''));

    if (rawBody) {
      assert.equal(
        req.headers['content-digest'],
        computeContentDigest(rawBody),
        'Content-Digest mismatch'
      );
    }

    const lines = components.map((comp) => {
      if (comp === '@method') {
        return `"@method": ${req.method}`;
      }
      if (comp === '@target-uri') {
        return `"@target-uri": ${baseUrl}${req.url}`;
      }
      return `"${comp}": ${req.headers[comp]}`;
    });

    const signatureBase = `${lines.join('\n')}\n"@signature-params": ${paramsPart}`;
    const sigB64 = sigHeader.replace(/^sig1=:/, '').replace(/:$/, '');

    const ok = crypto.verify(
      null,
      Buffer.from(signatureBase, 'utf8'),
      publicKey,
      Buffer.from(sigB64, 'base64')
    );
    assert.equal(ok, true, 'Invalid Ed25519 HTTP signature');
  };

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      const jsonBody = rawBody ? JSON.parse(rawBody) : null;

      res.setHeader('content-type', 'application/json');

      if (req.method === 'GET' && req.url === '/wallets/merchant') {
        res.end(
          JSON.stringify({
            id: `${baseUrl}/wallets/merchant`,
            publicName: 'Jimma Test Merchant',
            authServer: `${baseUrl}/auth`,
            resourceServer: `${baseUrl}/resource`,
            assetCode,
            assetScale: 2,
          })
        );
        return;
      }

      if (req.method === 'POST' && req.url === '/auth') {
        verifyRfc9421Signature(req, rawBody);
        res.end(
          JSON.stringify({
            access_token: {
              value: 'gnap_access_token_test',
              manage: `${baseUrl}/auth/token`,
              access: jsonBody.access_token.access,
            },
          })
        );
        return;
      }

      if (
        req.method === 'POST' &&
        req.url === '/resource/incoming-payments'
      ) {
        verifyRfc9421Signature(req, rawBody);
        assert.equal(req.headers.authorization, 'GNAP gnap_access_token_test');

        const id = `${baseUrl}/resource/incoming-payments/ip_1`;
        const record = {
          id,
          walletAddress: jsonBody.walletAddress,
          incomingAmount: jsonBody.incomingAmount,
          receivedAmount: {
            value: '0',
            assetCode,
            assetScale: 2,
          },
          completed: false,
          metadata: jsonBody.metadata,
        };
        incomingPayments.set('ip_1', record);
        res.statusCode = 201;
        res.end(JSON.stringify(record));
        return;
      }

      if (
        req.method === 'GET' &&
        req.url === '/resource/incoming-payments/ip_1'
      ) {
        verifyRfc9421Signature(req, '');
        assert.equal(req.headers.authorization, 'GNAP gnap_access_token_test');
        res.end(JSON.stringify(incomingPayments.get('ip_1')));
        return;
      }

      if (req.method === 'POST' && req.url === '/resource/quotes') {
        verifyRfc9421Signature(req, rawBody);
        res.statusCode = 201;
        res.end(
          JSON.stringify({
            id: `${baseUrl}/resource/quotes/q_1`,
            walletAddress: jsonBody.walletAddress,
            receiver: jsonBody.receiver,
          })
        );
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'not_found' }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    walletAddress: `${baseUrl}/wallets/merchant`,
    keyId,
    privateKeyPem,
    incomingPayments,
    close: () =>
      new Promise((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
};

describe('Open Payments client adapter unit tests', () => {
  it('normalizes wallet addresses and enforces HTTPS for remote hosts', () => {
    assert.equal(
      normalizeWalletAddressUrl('$ilp.example.com/alice/'),
      'https://ilp.example.com/alice'
    );
    assert.equal(
      normalizeWalletAddressUrl('http://127.0.0.1:3000/alice'),
      'http://127.0.0.1:3000/alice'
    );
    assert.throws(
      () => normalizeWalletAddressUrl('http://remote.example.com/alice'),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  });

  it('produces valid RFC 9421 Ed25519 signatures and Content-Digest headers', () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
    const body = JSON.stringify({ hello: 'jimma' });

    const signed = signHttpRequest({
      method: 'POST',
      url: 'https://auth.example.com/grant',
      headers: { authorization: 'GNAP tok123' },
      body,
      keyId: 'key-1',
      privateKeyPem,
      created: 1700000000,
    });

    assert.equal(signed['content-digest'], computeContentDigest(body));
    assert.match(signed['signature-input'], /^sig1=\("@method" "@target-uri" "authorization" "content-digest" "content-type"\)/);
    assert.ok(publicKey);
  });

  it('declares honest capability boundaries and executes signed Open Payments lifecycle', async () => {
    const testServer = await createSignedOpenPaymentsTestServer();
    try {
      const adapter = createOpenPaymentsAdapter();

      assert.equal(adapter.isSimulated, false);
      assert.equal(adapter.capabilities.balanceRetrieval, false);
      assert.throws(
        () => assertAdapterCapability(adapter, 'balanceRetrieval'),
        (err) => err instanceof ApiError && err.statusCode === 400
      );

      const validated = adapter.validateConnectionConfig({
        config: {
          walletAddress: testServer.walletAddress,
          keyId: testServer.keyId,
        },
        credentials: {
          privateKeyPem: testServer.privateKeyPem,
        },
      });

      const connection = {
        id: 'conn_op_1',
        config: validated.config,
      };

      const testResult = await adapter.testConnection({
        connection,
        credentials: validated.credentials,
      });
      assert.equal(testResult.ok, true);
      assert.equal(testResult.simulated, false);
      assert.equal(testResult.wallet.assetCode, 'ETB');

      const initiated = await adapter.initiatePayment({
        connection,
        credentials: validated.credentials,
        amountMinor: 18000,
        currency: 'ETB',
        reference: 'ORDER-OP-1',
      });
      assert.equal(initiated.status, 'pending');
      assert.equal(initiated.simulated, false);
      assert.equal(
        initiated.providerReference,
        `${testServer.baseUrl}/resource/incoming-payments/ip_1`
      );

      // Before funds arrive, verification keeps status pending
      const pendingCheck = await adapter.verifyPayment({
        connection,
        credentials: validated.credentials,
        providerReference: initiated.providerReference,
        expectedAmountMinor: 18000,
        expectedCurrency: 'ETB',
      });
      assert.equal(pendingCheck.status, 'pending');

      // Simulate Interledger/provider crediting incoming payment
      const ip = testServer.incomingPayments.get('ip_1');
      ip.receivedAmount.value = '18000';
      ip.completed = true;

      const verifiedCheck = await adapter.verifyPayment({
        connection,
        credentials: validated.credentials,
        providerReference: initiated.providerReference,
        expectedAmountMinor: 18000,
        expectedCurrency: 'ETB',
      });
      assert.equal(verifiedCheck.status, 'succeeded');
      assert.equal(verifiedCheck.amountMatches, true);
      assert.equal(verifiedCheck.currencyMatches, true);
      assert.equal(verifiedCheck.simulated, false);

      const quote = await adapter.createQuote({
        connection,
        credentials: validated.credentials,
        receiverIncomingPaymentUrl: initiated.providerReference,
      });
      assert.equal(quote.id, `${testServer.baseUrl}/resource/quotes/q_1`);
    } finally {
      await testServer.close();
    }
  });
});
