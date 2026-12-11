import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCheckoutPaymentOptions,
  resolvePaymentRoute,
} from '../../src/modules/payment-attempts/payment-router.js';

const makeEligibleDestinations = () => [
  {
    connection: {
      id: 'conn-mock-1',
      providerCode: 'mock',
      label: 'Mock CBE Receiving Account',
      isSimulated: true,
    },
    adapter: { kind: 'mock' },
  },
  {
    connection: {
      id: 'conn-mock-2',
      providerCode: 'mock',
      label: 'Mock Telebirr Receiving Wallet',
      isSimulated: true,
    },
    adapter: { kind: 'mock' },
  },
  {
    connection: {
      id: 'conn-op-1',
      providerCode: 'open_payments',
      label: 'Jimma Open Payments Treasury',
      isSimulated: false,
    },
    adapter: { kind: 'interledger' },
  },
];

describe('payment-router', () => {
  it('builds checkout payment options from eligible receiver destinations', () => {
    const options = buildCheckoutPaymentOptions({
      eligibleDestinations: makeEligibleDestinations(),
    });

    assert.equal(options.length, 3);
    assert.deepEqual(options[0], {
      routeKey: 'direct:mock:conn-mock-1',
      routeType: 'direct',
      senderProviderCode: 'mock',
      senderDisplayName: 'Mock Payer Channel (Dev / Testing Only)',
      destinationConnectionId: 'conn-mock-1',
      destinationProviderCode: 'mock',
      destinationLabel: 'Mock CBE Receiving Account',
      kind: 'mock',
      isSimulated: true,
      supportsSenderWalletInput: false,
    });
    assert.equal(options[2].routeType, 'interledger_open_payments');
    assert.equal(options[2].supportsSenderWalletInput, true);
  });

  it('resolves by explicit routeKey', () => {
    const resolved = resolvePaymentRoute({
      eligibleDestinations: makeEligibleDestinations(),
      routeKey: 'interledger_open_payments:open_payments:conn-op-1',
    });

    assert.equal(resolved.option.senderProviderCode, 'open_payments');
    assert.equal(resolved.option.destinationConnectionId, 'conn-op-1');
    assert.equal(resolved.option.routeType, 'interledger_open_payments');
    assert.equal(resolved.matchedDestination.connection.id, 'conn-op-1');
  });

  it('resolves by decoupled senderProviderCode and destinationConnectionId', () => {
    const resolved = resolvePaymentRoute({
      eligibleDestinations: makeEligibleDestinations(),
      senderProviderCode: 'mock',
      destinationConnectionId: 'conn-mock-2',
    });

    assert.equal(resolved.option.routeKey, 'direct:mock:conn-mock-2');
    assert.equal(resolved.option.destinationLabel, 'Mock Telebirr Receiving Wallet');
    assert.equal(resolved.matchedDestination.connection.id, 'conn-mock-2');
  });

  it('rejects unsupported cross-provider route pairs', () => {
    assert.throws(
      () =>
        resolvePaymentRoute({
          eligibleDestinations: makeEligibleDestinations(),
          senderProviderCode: 'open_payments',
          destinationConnectionId: 'conn-mock-1',
        }),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /No supported payment route/i);
        return true;
      }
    );
  });

  it('rejects ambiguous sender-only selection when multiple destinations support the method', () => {
    assert.throws(
      () =>
        resolvePaymentRoute({
          eligibleDestinations: makeEligibleDestinations(),
          senderProviderCode: 'mock',
        }),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /Multiple receiver destination accounts/i);
        return true;
      }
    );
  });

  it('resolves sender-only selection unambiguously when only one destination supports it', () => {
    const resolved = resolvePaymentRoute({
      eligibleDestinations: makeEligibleDestinations(),
      senderProviderCode: 'open_payments',
    });

    assert.equal(resolved.option.destinationConnectionId, 'conn-op-1');
    assert.equal(resolved.option.routeType, 'interledger_open_payments');
  });

  it('supports legacy connectionId fallback for backward compatibility', () => {
    const resolved = resolvePaymentRoute({
      eligibleDestinations: makeEligibleDestinations(),
      connectionId: 'conn-mock-1',
    });

    assert.equal(resolved.option.senderProviderCode, 'mock');
    assert.equal(resolved.option.destinationConnectionId, 'conn-mock-1');
    assert.equal(resolved.option.routeType, 'direct');
  });

  it('rejects missing selection parameters', () => {
    assert.throws(
      () =>
        resolvePaymentRoute({
          eligibleDestinations: makeEligibleDestinations(),
        }),
      (err) => {
        assert.equal(err.statusCode, 400);
        return true;
      }
    );
  });

  it('supports Ethiopian local channels (cbe, telebirr) direct and via Chapa gateway while blocking unsupported cross-bank direct pairs', () => {
    const destinations = [
      {
        connection: {
          id: 'conn-cbe-1',
          providerCode: 'cbe',
          label: 'Merchant CBE Account',
          isSimulated: true,
        },
        adapter: { kind: 'bank' },
      },
      {
        connection: {
          id: 'conn-chapa-1',
          providerCode: 'chapa',
          label: 'Merchant Chapa Settlement',
          isSimulated: false,
        },
        adapter: { kind: 'mobile_money' },
      },
    ];

    const options = buildCheckoutPaymentOptions({
      eligibleDestinations: destinations,
    });

    // CBE destination supports direct CBE; Chapa destination supports Chapa, CBE-via-Chapa, and Telebirr-via-Chapa
    assert.equal(options.length, 4);

    const telebirrViaChapa = resolvePaymentRoute({
      eligibleDestinations: destinations,
      senderProviderCode: 'telebirr',
      destinationConnectionId: 'conn-chapa-1',
    });
    assert.equal(telebirrViaChapa.option.routeType, 'chapa_gateway');
    assert.equal(telebirrViaChapa.option.isSimulated, false);

    assert.throws(
      () =>
        resolvePaymentRoute({
          eligibleDestinations: destinations,
          senderProviderCode: 'telebirr',
          destinationConnectionId: 'conn-cbe-1',
        }),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /No supported payment route/i);
        return true;
      }
    );
  });
});
