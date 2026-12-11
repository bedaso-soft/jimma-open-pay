import crypto from 'node:crypto';
import ApiError from '../../../utils/ApiError.js';
import {
  assertSupportedCurrency,
  assertValidMinorAmount,
  formatMinorToMajorString,
} from '../../../utils/money.js';
import { assertHmacSha256Signature } from './webhook-signature.js';

/**
 * Shared sandbox/simulated adapter factory for local Ethiopian bank & mobile-money rails
 * prior to live institutional gateway credentials.
 */
export const createLocalSandboxAdapter = ({
  code,
  displayName,
  kind,
  refPrefix,
  signatureHeader,
  configSchema,
  credentialsSchema,
  buildInstructions,
}) => {
  const payments = new Map();
  const idempotencyIndex = new Map();

  const validateConnectionConfig = ({ config = {}, credentials = {} } = {}) => {
    const parsedConfig = configSchema.safeParse(config);
    if (!parsedConfig.success) {
      const details = parsedConfig.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'config',
        message: issue.message,
      }));
      throw ApiError.badRequest(`Invalid ${displayName} configuration`, details);
    }

    const parsedCreds = credentialsSchema.safeParse(credentials);
    if (!parsedCreds.success) {
      const details = parsedCreds.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'credentials',
        message: issue.message,
      }));
      throw ApiError.badRequest(`Invalid ${displayName} credentials`, details);
    }

    return {
      config: parsedConfig.data,
      credentials: parsedCreds.data ?? {},
    };
  };

  const testConnection = async ({ connection }) => ({
    ok: true,
    providerCode: code,
    simulated: true,
    status: 'reachable',
    checkedAt: new Date().toISOString(),
    message: `${displayName} sandbox connection "${connection.label}" is ready (simulated dev/test channel)`,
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
      const existingRef = idempotencyIndex.get(`${connectionId}:${idempotencyKey}`);
      if (existingRef && payments.has(existingRef)) {
        return {
          ...payments.get(existingRef),
          idempotentReplay: true,
        };
      }
    }

    const outcome =
      requestedOutcome || connection.config?.defaultOutcome || 'pending';
    if (!['pending', 'succeeded', 'failed'].includes(outcome)) {
      throw ApiError.badRequest(`Unsupported sandbox outcome "${outcome}"`);
    }

    const providerReference = `${refPrefix}_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const record = {
      providerCode: code,
      simulated: true,
      providerReference,
      externalRequestReference: reference ?? null,
      connectionId,
      amountMinor,
      currency: normalizedCurrency,
      status: outcome,
      checkoutUrl: null,
      instructions: buildInstructions({
        connection,
        providerReference,
        majorAmount: formatMinorToMajorString(amountMinor),
        currency: normalizedCurrency,
      }),
      createdAt: now,
      verifiedAt: outcome === 'succeeded' ? now : null,
      failureReason: outcome === 'failed' ? `${displayName} sandbox declined` : null,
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
        `${displayName} reference "${providerReference}" not found`
      );
    }

    return {
      providerCode: code,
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
        `${displayName} reference "${providerReference}" not found`
      );
    }

    if (forceOutcome && record.status === 'pending') {
      if (!['succeeded', 'failed'].includes(forceOutcome)) {
        throw ApiError.badRequest('forceOutcome must be "succeeded" or "failed"');
      }
      record.status = forceOutcome;
      record.verifiedAt =
        forceOutcome === 'succeeded' ? new Date().toISOString() : null;
      record.failureReason =
        forceOutcome === 'failed' ? `${displayName} verification failed` : null;
    }

    const normalizedExpectedCurrency = expectedCurrency
      ? assertSupportedCurrency(expectedCurrency)
      : record.currency;

    return {
      providerCode: code,
      simulated: true,
      providerReference: record.providerReference,
      status: record.status,
      amountMinor: record.amountMinor,
      currency: record.currency,
      amountMatches:
        expectedAmountMinor === undefined ||
        record.amountMinor === expectedAmountMinor,
      currencyMatches: record.currency === normalizedExpectedCurrency,
      verifiedAt: record.verifiedAt,
      failureReason: record.failureReason,
    };
  };

  const getBalance = async ({ connection }) => ({
    providerCode: code,
    simulated: true,
    currency: 'ETB',
    availableBalanceMinor: connection.config?.simulatedBalanceMinor ?? 500_000,
    asOf: new Date().toISOString(),
  });

  const parseWebhook = async ({ payload }) => {
    if (!payload || typeof payload !== 'object') {
      throw ApiError.badRequest(`${displayName} webhook payload must be a JSON object`);
    }

    const { eventId, providerReference, eventType, status, amountMinor, currency } =
      payload;
    if (!eventId || !providerReference || !eventType) {
      throw ApiError.badRequest(
        `${displayName} webhook requires eventId, providerReference, and eventType`
      );
    }

    return {
      providerCode: code,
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

  const verifyWebhookSignature = ({ headers, payload, rawBody, credentials }) => {
    assertHmacSha256Signature({
      headers,
      headerNames: [signatureHeader],
      payload,
      rawBody,
      secret: credentials?.webhookSecret,
      providerLabel: displayName,
    });
  };

  return {
    code,
    displayName,
    kind,
    isSimulated: true,
    supportedCurrencies: ['ETB'],
    capabilities: {
      paymentInitiation: true,
      paymentVerification: true,
      statusLookup: true,
      balanceRetrieval: true,
      refunds: false,
      webhooks: true,
    },
    validateConnectionConfig,
    testConnection,
    initiatePayment,
    verifyPayment,
    lookupPaymentStatus,
    getBalance,
    parseWebhook,
    verifyWebhookSignature,
  };
};
