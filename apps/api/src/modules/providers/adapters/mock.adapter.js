import crypto from 'node:crypto';
import { z } from 'zod';
import ApiError from '../../../utils/ApiError.js';
import {
  assertSupportedCurrency,
  assertValidMinorAmount,
} from '../../../utils/money.js';

const configSchema = z
  .object({
    merchantLabel: z
      .string()
      .trim()
      .min(2, 'merchantLabel must be at least 2 characters')
      .max(100, 'merchantLabel must be at most 100 characters')
      .optional(),
    defaultOutcome: z
      .enum(['pending', 'succeeded', 'failed'])
      .default('pending'),
    simulatedBalanceMinor: z
      .number()
      .int()
      .min(0)
      .max(1_000_000_000)
      .default(250_000),
  })
  .strict();

const credentialsSchema = z
  .object({
    sandboxToken: z.string().trim().min(4).max(128).optional(),
  })
  .strict()
  .optional();

export const createMockProviderAdapter = () => {
  const payments = new Map();
  const idempotencyIndex = new Map();

  const validateConnectionConfig = ({ config = {}, credentials = {} } = {}) => {
    const parsedConfig = configSchema.safeParse(config);
    if (!parsedConfig.success) {
      const details = parsedConfig.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'config',
        message: issue.message,
      }));
      throw ApiError.badRequest('Invalid mock provider configuration', details);
    }

    const parsedCreds = credentialsSchema.safeParse(credentials);
    if (!parsedCreds.success) {
      const details = parsedCreds.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'credentials',
        message: issue.message,
      }));
      throw ApiError.badRequest('Invalid mock provider credentials', details);
    }

    return {
      config: parsedConfig.data,
      credentials: parsedCreds.data ?? {},
    };
  };

  const testConnection = async ({ connection }) => ({
    ok: true,
    providerCode: 'mock',
    simulated: true,
    status: 'reachable',
    checkedAt: new Date().toISOString(),
    message: `Mock provider connection "${connection.label}" is ready for development testing only`,
  });

  const initiatePayment = async ({
    connection,
    amountMinor,
    currency,
    reference,
    idempotencyKey,
    requestedOutcome,
  }) => {
    assertValidMinorAmount(amountMinor);
    const normalizedCurrency = assertSupportedCurrency(currency);

    const connectionId = String(connection.id ?? connection._id);
    if (idempotencyKey) {
      const dedupKey = `${connectionId}:${idempotencyKey}`;
      const existingRef = idempotencyIndex.get(dedupKey);
      if (existingRef && payments.has(existingRef)) {
        const existing = payments.get(existingRef);
        return {
          ...existing,
          idempotentReplay: true,
        };
      }
    }

    const outcome =
      requestedOutcome || connection.config?.defaultOutcome || 'pending';
    if (!['pending', 'succeeded', 'failed'].includes(outcome)) {
      throw ApiError.badRequest(`Unsupported mock outcome "${outcome}"`);
    }

    const providerReference = `mock_pay_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const record = {
      providerCode: 'mock',
      simulated: true,
      providerReference,
      externalRequestReference: reference ?? null,
      connectionId,
      amountMinor,
      currency: normalizedCurrency,
      status: outcome,
      checkoutUrl: `https://mock.jimma-open-pay.local/checkout/${providerReference}`,
      instructions:
        'Simulated mock payment for development testing only — not a real financial transaction.',
      createdAt: now,
      verifiedAt: outcome === 'succeeded' ? now : null,
      failureReason:
        outcome === 'failed' ? 'Simulated provider decline' : null,
      refundedAmountMinor: 0,
    };

    payments.set(providerReference, record);
    if (idempotencyKey) {
      idempotencyIndex.set(`${connectionId}:${idempotencyKey}`, providerReference);
    }

    return { ...record, idempotentReplay: false };
  };

  const lookupPaymentStatus = async ({ providerReference }) => {
    const record = payments.get(providerReference);
    if (!record) {
      throw ApiError.notFound(
        `Mock payment reference "${providerReference}" not found`
      );
    }

    return {
      providerCode: 'mock',
      simulated: true,
      providerReference: record.providerReference,
      status: record.status,
      amountMinor: record.amountMinor,
      currency: record.currency,
      verifiedAt: record.verifiedAt,
      failureReason: record.failureReason,
    };
  };

  const verifyPayment = async ({
    providerReference,
    expectedAmountMinor,
    expectedCurrency,
    forceOutcome,
  }) => {
    const record = payments.get(providerReference);
    if (!record) {
      throw ApiError.notFound(
        `Mock payment reference "${providerReference}" not found`
      );
    }

    if (forceOutcome) {
      if (!['succeeded', 'failed'].includes(forceOutcome)) {
        throw ApiError.badRequest(
          'forceOutcome must be "succeeded" or "failed"'
        );
      }

      if (record.status === 'pending') {
        record.status = forceOutcome;
        record.verifiedAt =
          forceOutcome === 'succeeded' ? new Date().toISOString() : null;
        record.failureReason =
          forceOutcome === 'failed' ? 'Simulated verification failure' : null;
      }
    }

    const normalizedExpectedCurrency = expectedCurrency
      ? assertSupportedCurrency(expectedCurrency)
      : record.currency;
    const amountMatches =
      expectedAmountMinor === undefined ||
      record.amountMinor === expectedAmountMinor;
    const currencyMatches = record.currency === normalizedExpectedCurrency;

    return {
      providerCode: 'mock',
      simulated: true,
      providerReference: record.providerReference,
      status: record.status,
      amountMinor: record.amountMinor,
      currency: record.currency,
      amountMatches,
      currencyMatches,
      verifiedAt: record.verifiedAt,
      failureReason: record.failureReason,
    };
  };

  const getBalance = async ({ connection }) => ({
    providerCode: 'mock',
    simulated: true,
    currency: 'ETB',
    availableBalanceMinor: connection.config?.simulatedBalanceMinor ?? 250_000,
    asOf: new Date().toISOString(),
  });

  const refundPayment = async ({ providerReference, amountMinor }) => {
    const record = payments.get(providerReference);
    if (!record) {
      throw ApiError.notFound(
        `Mock payment reference "${providerReference}" not found`
      );
    }

    if (record.status !== 'succeeded') {
      throw ApiError.conflict(
        `Only succeeded mock payments can be refunded (current status: ${record.status})`
      );
    }

    const refundAmount =
      amountMinor !== undefined
        ? assertValidMinorAmount(amountMinor)
        : record.amountMinor;

    if (refundAmount > record.amountMinor - record.refundedAmountMinor) {
      throw ApiError.badRequest('Refund amount exceeds remaining captured amount');
    }

    record.refundedAmountMinor += refundAmount;
    if (record.refundedAmountMinor === record.amountMinor) {
      record.status = 'refunded';
    }

    return {
      providerCode: 'mock',
      simulated: true,
      providerReference: record.providerReference,
      refundReference: `mock_ref_${crypto.randomUUID()}`,
      status: record.status,
      refundedAmountMinor: refundAmount,
      currency: record.currency,
      refundedAt: new Date().toISOString(),
    };
  };

  const parseWebhook = async ({ payload }) => {
    if (!payload || typeof payload !== 'object') {
      throw ApiError.badRequest('Mock webhook payload must be a JSON object');
    }

    const { eventId, providerReference, eventType, status, amountMinor, currency } =
      payload;

    if (!eventId || !providerReference || !eventType) {
      throw ApiError.badRequest(
        'Mock webhook payload requires eventId, providerReference, and eventType'
      );
    }

    return {
      providerCode: 'mock',
      simulated: true,
      eventId: String(eventId),
      providerReference: String(providerReference),
      eventType: String(eventType),
      status: status ?? null,
      amountMinor:
        amountMinor !== undefined ? assertValidMinorAmount(amountMinor) : null,
      currency: currency ? assertSupportedCurrency(currency) : null,
    };
  };

  return {
    code: 'mock',
    displayName: 'Mock Payment Provider (Development / Testing Only)',
    kind: 'mock',
    isSimulated: true,
    supportedCurrencies: ['ETB'],
    capabilities: {
      paymentInitiation: true,
      paymentVerification: true,
      statusLookup: true,
      balanceRetrieval: true,
      refunds: true,
      webhooks: true,
    },
    validateConnectionConfig,
    testConnection,
    initiatePayment,
    verifyPayment,
    lookupPaymentStatus,
    getBalance,
    refundPayment,
    parseWebhook,
  };
};
