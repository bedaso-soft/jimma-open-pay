import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from '../../src/config/env.js';
import { createReceiptService } from '../../src/modules/receipts/receipt.service.js';
import { createTransactionService } from '../../src/modules/transactions/transaction.service.js';
import { createReconciliationService } from '../../src/modules/reconciliation/reconciliation.service.js';
import { createProviderRegistry } from '../../src/modules/providers/adapters/provider-registry.js';
import { createMockProviderAdapter } from '../../src/modules/providers/adapters/mock.adapter.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://localhost:27017/jimma-open-pay-test',
  JWT_SECRET: 'unit-test-secret-at-least-32-characters-long',
});

const silentLogger = {
  error: () => {},
  warn: () => {},
  info: () => {},
  debug: () => {},
};

describe('transactions, receipts, and reconciliation unit tests', () => {
  it('idempotently records one Transaction and one Receipt per verified PaymentAttempt', async () => {
    const repos = createInMemoryRepositories();
    const receiptService = createReceiptService({
      receiptRepository: repos.receiptRepository,
      accountRepository: repos.accountRepository,
      membershipRepository: repos.membershipRepository,
    });
    const transactionService = createTransactionService({
      transactionRepository: repos.transactionRepository,
      accountRepository: repos.accountRepository,
      membershipRepository: repos.membershipRepository,
      receiptService,
      logger: silentLogger,
    });

    const user = await repos.userRepository.create({
      fullName: 'Merchant',
      email: 'm@jimma.et',
      passwordHash: 'hash',
    });
    const account = await repos.accountRepository.create({
      type: 'personal',
      name: 'Personal',
      ownerUserId: user._id,
    });
    const request = await repos.paymentRequestRepository.create({
      publicCode: 'jop_unit1',
      mode: 'dynamic',
      purpose: 'checkout',
      ownerType: 'user',
      ownerUserId: user._id,
      accountId: account._id,
      createdByUserId: user._id,
      title: 'Coffee Beans',
      receiverDisplayName: 'Merchant',
      currency: 'ETB',
      amountMinor: 10000,
      status: 'active',
    });
    const attempt = await repos.paymentAttemptRepository.create({
      paymentRequestId: request._id,
      publicCode: request.publicCode,
      accountId: account._id,
      connectionId: '507f1f77bcf86cd799439011',
      providerCode: 'mock',
      providerReference: 'mock_pay_unit_1',
      isSimulated: true,
      idempotencyKey: 'idem-1',
      amountMinor: 10000,
      currency: 'ETB',
      status: 'succeeded',
      guestTokenHash: 'hash',
      verifiedAt: new Date(),
    });

    const first = await transactionService.recordVerifiedPayment({
      attempt,
      request,
      verificationSource: 'provider_api',
    });
    assert.equal(first.created, true);
    assert.equal(first.transaction.amountMinor, 10000);
    assert.equal(first.transaction.receiptId, first.receipt.id);
    assert.match(first.receipt.receiptNumber, /^JOP-RCP-/);

    const replay = await transactionService.recordVerifiedPayment({
      attempt,
      request,
      verificationSource: 'webhook',
    });
    assert.equal(replay.created, false);
    assert.equal(replay.transaction.id, first.transaction.id);
    assert.equal(replay.receipt.id, first.receipt.id);
  });

  it('classifies statement discrepancies without mutating verified ledger transactions', async () => {
    const repos = createInMemoryRepositories();
    const providerRegistry = createProviderRegistry({
      adapters: [createMockProviderAdapter()],
    });
    const receiptService = createReceiptService({
      receiptRepository: repos.receiptRepository,
      accountRepository: repos.accountRepository,
      membershipRepository: repos.membershipRepository,
    });
    const transactionService = createTransactionService({
      transactionRepository: repos.transactionRepository,
      accountRepository: repos.accountRepository,
      membershipRepository: repos.membershipRepository,
      receiptService,
      logger: silentLogger,
    });
    const reconciliationService = createReconciliationService({
      reconciliationRepository: repos.reconciliationRepository,
      accountRepository: repos.accountRepository,
      membershipRepository: repos.membershipRepository,
      transactionRepository: repos.transactionRepository,
      paymentAttemptRepository: repos.paymentAttemptRepository,
      providerConnectionRepository: repos.providerConnectionRepository,
      providerRegistry,
      webhookEventRepository: repos.webhookEventRepository,
      logger: silentLogger,
    });

    const user = await repos.userRepository.create({
      fullName: 'Owner',
      email: 'owner@jimma.et',
      passwordHash: 'hash',
    });
    const account = await repos.accountRepository.create({
      type: 'personal',
      name: 'Personal',
      ownerUserId: user._id,
    });

    await repos.transactionRepository.create({
      transactionReference: 'JOP-TXN-1',
      paymentAttemptId: '507f1f77bcf86cd799439021',
      paymentRequestId: '507f1f77bcf86cd799439031',
      accountId: account._id,
      ownerType: 'user',
      ownerUserId: user._id,
      connectionId: '507f1f77bcf86cd799439041',
      providerCode: 'mock',
      providerReference: 'ref_matched',
      isSimulated: true,
      amountMinor: 5000,
      netAmountMinor: 5000,
      currency: 'ETB',
      status: 'verified',
      verificationSource: 'provider_api',
      verifiedAt: new Date(),
    });

    await repos.transactionRepository.create({
      transactionReference: 'JOP-TXN-2',
      paymentAttemptId: '507f1f77bcf86cd799439022',
      paymentRequestId: '507f1f77bcf86cd799439032',
      accountId: account._id,
      ownerType: 'user',
      ownerUserId: user._id,
      connectionId: '507f1f77bcf86cd799439041',
      providerCode: 'mock',
      providerReference: 'ref_mismatch',
      isSimulated: true,
      amountMinor: 8000,
      netAmountMinor: 8000,
      currency: 'ETB',
      status: 'verified',
      verificationSource: 'provider_api',
      verifiedAt: new Date(),
    });

    await repos.transactionRepository.create({
      transactionReference: 'JOP-TXN-3',
      paymentAttemptId: '507f1f77bcf86cd799439023',
      paymentRequestId: '507f1f77bcf86cd799439033',
      accountId: account._id,
      ownerType: 'user',
      ownerUserId: user._id,
      connectionId: '507f1f77bcf86cd799439041',
      providerCode: 'mock',
      providerReference: 'ref_only_ledger',
      isSimulated: true,
      amountMinor: 3000,
      netAmountMinor: 3000,
      currency: 'ETB',
      status: 'verified',
      verificationSource: 'provider_api',
      verifiedAt: new Date(),
    });

    const run = await reconciliationService.createRun({
      userId: user._id,
      accountId: account._id,
      mode: 'statement_import',
      providerCode: 'mock',
      providerRecords: [
        { providerReference: 'ref_matched', amountMinor: 5000, currency: 'ETB', status: 'succeeded' },
        { providerReference: 'ref_mismatch', amountMinor: 7500, currency: 'ETB', status: 'succeeded' },
        { providerReference: 'ref_only_provider', amountMinor: 9000, currency: 'ETB', status: 'succeeded' },
      ],
    });

    assert.equal(run.summary.matched, 1);
    assert.equal(run.summary.amountMismatches, 1);
    assert.equal(run.summary.missingInLedger, 1);
    assert.equal(run.summary.missingAtProvider, 1);
    assert.equal(run.summary.needsInvestigation, 3);

    // Ledger transaction amounts remain untouched
    const unchanged = await repos.transactionRepository.findByProviderReference(
      'mock',
      'ref_mismatch'
    );
    assert.equal(unchanged.amountMinor, 8000);
    assert.ok(testEnv && transactionService);

    const openItem = run.items.find(
      (item) => item.classification === 'amount_mismatch'
    );
    const resolvedRun = await reconciliationService.resolveItem({
      runId: run.id,
      itemId: openItem.itemId,
      userId: user._id,
      resolutionStatus: 'resolved',
      resolutionNote: 'Confirmed provider fee deduction of 500 minor units',
    });
    assert.equal(resolvedRun.summary.needsInvestigation, 2);
  });
});
