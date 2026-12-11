import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from '../../src/config/env.js';
import { createCredentialCipher } from '../../src/utils/encryption.js';
import {
  assertSupportedCurrency,
  assertValidMinorAmount,
} from '../../src/utils/money.js';
import ApiError from '../../src/utils/ApiError.js';
import { assertAdapterCapability } from '../../src/modules/providers/adapters/provider-adapter.interface.js';
import { createProviderRegistry } from '../../src/modules/providers/adapters/provider-registry.js';
import { createMockProviderAdapter } from '../../src/modules/providers/adapters/mock.adapter.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
  JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long',
  PROVIDER_CREDENTIALS_KEY: 'provider-encryption-secret-at-least-32-chars',
});

describe('credential encryption and money minor-unit helpers', () => {
  it('encrypts and decrypts provider credentials and detects tampering', () => {
    const cipher = createCredentialCipher({ env: testEnv });
    const encrypted = cipher.encryptJson({
      sandboxToken: 'tok_test_123456',
      merchantCode: 'JM-01',
    });

    assert.ok(encrypted.iv);
    assert.ok(encrypted.tag);
    assert.ok(encrypted.ciphertext);
    assert.equal(encrypted.ciphertext.includes('tok_test_123456'), false);

    const decrypted = cipher.decryptJson(encrypted);
    assert.deepEqual(decrypted, {
      sandboxToken: 'tok_test_123456',
      merchantCode: 'JM-01',
    });

    assert.throws(() =>
      cipher.decryptJson({
        ...encrypted,
        tag: Buffer.from('0'.repeat(16)).toString('base64'),
      })
    );
  });

  it('rejects floating-point or non-positive amounts and unsupported currencies', () => {
    assert.equal(assertValidMinorAmount(25000), 25000);
    assert.equal(assertSupportedCurrency('etb'), 'ETB');

    assert.throws(
      () => assertValidMinorAmount(10.5),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
    assert.throws(
      () => assertValidMinorAmount(0),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
    assert.throws(
      () => assertSupportedCurrency('XYZ'),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  });
});

describe('provider registry and mock provider adapter', () => {
  it('validates adapter capabilities and blocks unsupported operations', () => {
    const invalidAdapter = { code: 'broken' };
    assert.throws(() => createProviderRegistry({ adapters: [invalidAdapter] }));

    const minimalAdapter = {
      code: 'custom_bank',
      displayName: 'Custom Bank',
      kind: 'bank',
      isSimulated: false,
      supportedCurrencies: ['ETB'],
      capabilities: {
        paymentInitiation: false,
        paymentVerification: true,
        statusLookup: false,
        balanceRetrieval: false,
        refunds: false,
        webhooks: false,
      },
      validateConnectionConfig: () => ({ config: {}, credentials: {} }),
      testConnection: async () => ({ ok: true }),
      verifyPayment: async () => ({ status: 'succeeded' }),
    };

    const registry = createProviderRegistry({ adapters: [minimalAdapter] });
    assert.equal(registry.has('custom_bank'), true);
    assert.throws(
      () => assertAdapterCapability(minimalAdapter, 'refunds'),
      (err) => err instanceof ApiError && err.statusCode === 400
    );
  });

  it('supports idempotent initiation, verification, balance, and refunds on mock adapter', async () => {
    const adapter = createMockProviderAdapter();
    const connection = {
      id: 'conn_1',
      config: { defaultOutcome: 'pending', simulatedBalanceMinor: 500000 },
    };

    const first = await adapter.initiatePayment({
      connection,
      amountMinor: 15000,
      currency: 'ETB',
      reference: 'ORDER-1',
      idempotencyKey: 'idem-001',
    });

    assert.equal(first.simulated, true);
    assert.equal(first.status, 'pending');
    assert.equal(first.idempotentReplay, false);

    const replay = await adapter.initiatePayment({
      connection,
      amountMinor: 15000,
      currency: 'ETB',
      reference: 'ORDER-1',
      idempotencyKey: 'idem-001',
    });
    assert.equal(replay.providerReference, first.providerReference);
    assert.equal(replay.idempotentReplay, true);

    await assert.rejects(
      () => adapter.refundPayment({ providerReference: first.providerReference }),
      (err) => err instanceof ApiError && err.statusCode === 409
    );

    const verified = await adapter.verifyPayment({
      providerReference: first.providerReference,
      expectedAmountMinor: 15000,
      expectedCurrency: 'ETB',
      forceOutcome: 'succeeded',
    });
    assert.equal(verified.status, 'succeeded');
    assert.equal(verified.amountMatches, true);
    assert.equal(verified.currencyMatches, true);
    assert.equal(verified.simulated, true);

    const balance = await adapter.getBalance({ connection });
    assert.equal(balance.availableBalanceMinor, 500000);
    assert.equal(balance.simulated, true);

    const refund = await adapter.refundPayment({
      providerReference: first.providerReference,
      amountMinor: 15000,
    });
    assert.equal(refund.status, 'refunded');
    assert.equal(refund.simulated, true);
  });
});
