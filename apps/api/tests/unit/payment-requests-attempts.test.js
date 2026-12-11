import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../../src/utils/ApiError.js';
import { parseEnv } from '../../src/config/env.js';
import {
  computeEffectiveRequestStatus,
  serializePublicCheckoutRequest,
} from '../../src/modules/payment-requests/payment-request.model.js';
import { createPaymentRequestService } from '../../src/modules/payment-requests/payment-request.service.js';
import { createPaymentAttemptService } from '../../src/modules/payment-attempts/payment-attempt.service.js';
import { createProviderRegistry } from '../../src/modules/providers/adapters/provider-registry.js';
import { createMockProviderAdapter } from '../../src/modules/providers/adapters/mock.adapter.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
  JWT_SECRET: 'unit-test-secret-at-least-32-characters-long',
  CLIENT_URL: 'http://localhost:5173',
});

const silentLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

const setupCheckoutDomain = async () => {
  const repos = createInMemoryRepositories();
  const providerRegistry = createProviderRegistry({
    adapters: [createMockProviderAdapter()],
  });

  const user = await repos.userRepository.create({
    fullName: 'Merchant User',
    email: 'merchant@example.com',
    passwordHash: 'hash',
  });
  const account = await repos.accountRepository.create({
    type: 'personal',
    name: 'Merchant Personal',
    ownerUserId: user._id,
    defaultCurrency: 'ETB',
  });
  const connection = await repos.providerConnectionRepository.create({
    providerCode: 'mock',
    accountId: account._id,
    ownerType: 'user',
    ownerUserId: user._id,
    createdByUserId: user._id,
    label: 'Mock Sandbox',
    isSimulated: true,
    status: 'active',
    config: { defaultOutcome: 'pending' },
  });

  const paymentRequestService = createPaymentRequestService({
    env: testEnv,
    paymentRequestRepository: repos.paymentRequestRepository,
    accountRepository: repos.accountRepository,
    workspaceRepository: repos.workspaceRepository,
    membershipRepository: repos.membershipRepository,
    providerConnectionRepository: repos.providerConnectionRepository,
    logger: silentLogger,
  });

  const paymentAttemptService = createPaymentAttemptService({
    env: testEnv,
    paymentAttemptRepository: repos.paymentAttemptRepository,
    paymentRequestRepository: repos.paymentRequestRepository,
    paymentRequestService,
    providerConnectionRepository: repos.providerConnectionRepository,
    providerRegistry,
    logger: silentLogger,
  });

  return {
    repos,
    user,
    account,
    connection,
    providerRegistry,
    paymentRequestService,
    paymentAttemptService,
  };
};

describe('paymentRequest and paymentAttempt unit behavior', () => {
  it('computes expiration status and omits private fields from public checkout serialization', () => {
    const expired = computeEffectiveRequestStatus({
      status: 'active',
      expiresAt: new Date(Date.now() - 60_000),
    });
    assert.equal(expired, 'expired');

    const publicView = serializePublicCheckoutRequest(
      {
        _id: 'req1',
        publicCode: 'jop_abc123',
        mode: 'dynamic',
        purpose: 'checkout',
        ownerUserId: 'secret-owner-id',
        workspaceId: 'secret-ws-id',
        title: 'Coffee Order',
        receiverDisplayName: 'Jimma Roasters',
        currency: 'ETB',
        amountMinor: 2500,
        status: 'active',
      },
      { clientBaseUrl: 'http://localhost:5173', availableProviders: [] }
    );

    assert.equal(publicView.ownerUserId, undefined);
    assert.equal(publicView.workspaceId, undefined);
    assert.equal(
      publicView.paymentLink,
      'http://localhost:5173/pay/jop_abc123'
    );
  });

  it('requires active provider connection and enforces static/dynamic checkout rules', async () => {
    const {
      repos,
      user,
      connection,
      paymentRequestService,
      paymentAttemptService,
    } = await setupCheckoutDomain();

    const emptyAccount = await repos.accountRepository.create({
      type: 'personal',
      name: 'No Provider Account',
      ownerUserId: user._id,
    });

    await assert.rejects(
      () =>
        paymentRequestService.createPaymentRequest({
          userId: user._id,
          userFullName: user.fullName,
          accountId: emptyAccount._id,
          mode: 'static',
          title: 'Static Shop QR',
        }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    const dynamicReq = await paymentRequestService.createPaymentRequest({
      userId: user._id,
      userFullName: user.fullName,
      accountId: (await repos.accountRepository.findPersonalByUserId(user._id))
        ._id,
      mode: 'dynamic',
      purpose: 'checkout',
      title: 'Invoice #10',
      amountMinor: 12000,
    });

    // Guest cannot override fixed dynamic amount
    await assert.rejects(
      () =>
        paymentAttemptService.initiateAttempt({
          publicCode: dynamicReq.publicCode,
          connectionId: String(connection._id),
          amountMinor: 100,
          idempotencyKey: 'idem-bad-amount',
        }),
      (err) => err instanceof ApiError && err.statusCode === 400
    );

    // Initiation creates pending attempt with guest token, never immediate succeeded
    const initResult = await paymentAttemptService.initiateAttempt({
      publicCode: dynamicReq.publicCode,
      connectionId: String(connection._id),
      idempotencyKey: 'idem-good-01',
      requestedOutcome: 'succeeded',
    });
    assert.equal(initResult.attempt.status, 'pending');
    assert.equal(initResult.simulated, true);
    assert.ok(initResult.attemptAccessToken);

    // Authoritative verify transitions attempt to succeeded and completes single-use request
    const verifyResult = await paymentAttemptService.verifyAttempt({
      publicCode: dynamicReq.publicCode,
      attemptId: initResult.attempt.id,
      attemptToken: initResult.attemptAccessToken,
    });
    assert.equal(verifyResult.attempt.status, 'succeeded');

    const refreshedReq = await paymentRequestService.getPaymentRequest({
      requestId: dynamicReq.id,
      userId: user._id,
    });
    assert.equal(refreshedReq.status, 'completed');
    assert.equal(refreshedReq.collectedAmountMinor, 12000);
    assert.equal(refreshedReq.successfulPaymentCount, 1);
  });

  it('rejects provider amount mismatch during verification without marking succeeded', async () => {
    const {
      repos,
      user,
      account,
      connection,
      providerRegistry,
      paymentRequestService,
      paymentAttemptService,
    } = await setupCheckoutDomain();

    const staticReq = await paymentRequestService.createPaymentRequest({
      userId: user._id,
      userFullName: user.fullName,
      accountId: account._id,
      mode: 'static',
      title: 'Market QR',
    });

    const initiated = await paymentAttemptService.initiateAttempt({
      publicCode: staticReq.publicCode,
      connectionId: String(connection._id),
      amountMinor: 5000,
      idempotencyKey: 'idem-mismatch',
    });

    // Monkey-patch mock adapter response to simulate tampered/mismatched provider amount
    const mockAdapter = providerRegistry.get('mock');
    const origVerify = mockAdapter.verifyPayment;
    mockAdapter.verifyPayment = async () => ({
      providerCode: 'mock',
      simulated: true,
      providerReference: initiated.attempt.providerReference,
      status: 'succeeded',
      amountMinor: 100,
      currency: 'ETB',
      amountMatches: false,
      currencyMatches: true,
    });

    try {
      await assert.rejects(
        () =>
          paymentAttemptService.verifyAttempt({
            publicCode: staticReq.publicCode,
            attemptId: initiated.attempt.id,
            attemptToken: initiated.attemptAccessToken,
          }),
        (err) => err instanceof ApiError && err.statusCode === 409
      );

      const failedAttempt = await repos.paymentAttemptRepository.findById(
        initiated.attempt.id
      );
      assert.equal(failedAttempt.status, 'failed');
    } finally {
      mockAdapter.verifyPayment = origVerify;
    }
  });
});
