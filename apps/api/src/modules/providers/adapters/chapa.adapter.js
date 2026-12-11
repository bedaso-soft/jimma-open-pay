import crypto from 'node:crypto';
import { z } from 'zod';
import ApiError from '../../../utils/ApiError.js';
import {
  assertSupportedCurrency,
  assertValidMinorAmount,
  formatMinorToMajorString,
  parseMajorDecimalToMinor,
} from '../../../utils/money.js';
import { assertHmacSha256Signature } from './webhook-signature.js';

const DEFAULT_CHAPA_API_BASE = 'https://api.chapa.co';

const normalizeApiBaseUrl = (rawUrl) => {
  const candidate = (rawUrl || DEFAULT_CHAPA_API_BASE).trim().replace(/\/+$/, '');
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw ApiError.badRequest('apiBaseUrl must be a valid URL');
  }

  const isLocalHost =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
    throw ApiError.badRequest(
      'Chapa apiBaseUrl must use https (http allowed only for localhost testing)'
    );
  }

  return candidate;
};

const configSchema = z
  .object({
    apiBaseUrl: z.string().trim().optional(),
    returnUrl: z.string().trim().url('returnUrl must be a valid URL').optional(),
    callbackUrl: z.string().trim().url('callbackUrl must be a valid URL').optional(),
    merchantDisplayName: z.string().trim().min(2).max(100).optional(),
  })
  .strict();

const credentialsSchema = z
  .object({
    secretKey: z
      .string()
      .trim()
      .min(8, 'Chapa secretKey must be at least 8 characters')
      .max(256),
    webhookSecret: z.string().trim().min(8).max(256).optional(),
  })
  .strict();

const parseJsonSafe = async (response) => {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

const extractChapaMessage = (body, fallback) =>
  (typeof body?.message === 'string' && body.message) || fallback;

export const createChapaAdapter = ({ fetchImpl = fetch } = {}) => {
  const validateConnectionConfig = ({ config = {}, credentials = {} } = {}) => {
    const parsedConfig = configSchema.safeParse(config);
    if (!parsedConfig.success) {
      const details = parsedConfig.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'config',
        message: issue.message,
      }));
      throw ApiError.badRequest('Invalid Chapa configuration', details);
    }

    const parsedCreds = credentialsSchema.safeParse(credentials);
    if (!parsedCreds.success) {
      const details = parsedCreds.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'credentials',
        message: issue.message,
      }));
      throw ApiError.badRequest('Invalid Chapa credentials', details);
    }

    return {
      config: {
        ...parsedConfig.data,
        apiBaseUrl: normalizeApiBaseUrl(parsedConfig.data.apiBaseUrl),
      },
      credentials: parsedCreds.data,
    };
  };

  const requestChapa = async ({ connection, credentials, path, method = 'GET', body }) => {
    const secretKey = credentials?.secretKey;
    if (!secretKey) {
      throw ApiError.badRequest('Chapa secretKey credential is missing on connection');
    }

    const baseUrl = normalizeApiBaseUrl(connection?.config?.apiBaseUrl);
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${secretKey}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      throw ApiError.badGateway(
        `Chapa request failed: ${error?.message || 'network unreachable'}`
      );
    }

    const json = await parseJsonSafe(response);
    if (!response.ok || json?.status === 'failed') {
      const msg = extractChapaMessage(
        json,
        `Chapa API error (${response.status})`
      );
      if (response.status >= 400 && response.status < 500) {
        throw ApiError.badRequest(msg);
      }
      throw ApiError.badGateway(msg);
    }

    return json;
  };

  const testConnection = async ({ connection, credentials }) => {
    const json = await requestChapa({
      connection,
      credentials,
      path: '/v1/banks',
      method: 'GET',
    });

    const bankCount = Array.isArray(json?.data) ? json.data.length : 0;
    return {
      ok: true,
      providerCode: 'chapa',
      simulated: false,
      status: 'reachable',
      checkedAt: new Date().toISOString(),
      message: `Connected to Chapa API (${bankCount} supported bank channels reported)`,
    };
  };

  const initiatePayment = async ({
    connection,
    credentials,
    amountMinor,
    currency,
    reference,
    returnUrl,
  }) => {
    assertValidMinorAmount(amountMinor);
    const normalizedCurrency = assertSupportedCurrency(currency);
    const txRef = `jop_chapa_${crypto.randomUUID()}`;

    const payload = {
      amount: formatMinorToMajorString(amountMinor),
      currency: normalizedCurrency,
      tx_ref: txRef,
      ...(returnUrl || connection.config?.returnUrl
        ? { return_url: returnUrl || connection.config.returnUrl }
        : {}),
      ...(connection.config?.callbackUrl
        ? { callback_url: connection.config.callbackUrl }
        : {}),
      customization: {
        title:
          connection.config?.merchantDisplayName ||
          connection.label ||
          'Jimma Open Pay',
        description: reference
          ? `Payment request ${reference}`
          : 'Jimma Open Pay checkout',
      },
    };

    const json = await requestChapa({
      connection,
      credentials,
      path: '/v1/transaction/initialize',
      method: 'POST',
      body: payload,
    });

    const checkoutUrl = json?.data?.checkout_url;
    if (!checkoutUrl) {
      throw ApiError.badGateway('Chapa initialize response omitted checkout_url');
    }

    return {
      providerCode: 'chapa',
      simulated: false,
      providerReference: txRef,
      externalRequestReference: reference ?? null,
      connectionId: String(connection.id ?? connection._id),
      amountMinor,
      currency: normalizedCurrency,
      status: 'pending',
      checkoutUrl,
      instructions:
        'Open the Chapa checkout link to complete payment via Telebirr, CBE, or bank transfer, then verify status.',
      createdAt: new Date().toISOString(),
      verifiedAt: null,
      failureReason: null,
      idempotentReplay: false,
    };
  };

  const lookupPaymentStatus = async ({
    connection,
    credentials,
    providerReference,
  }) => {
    const json = await requestChapa({
      connection,
      credentials,
      path: `/v1/transaction/verify/${encodeURIComponent(providerReference)}`,
      method: 'GET',
    });

    const data = json?.data ?? {};
    const remoteStatus = String(data.status || '').toLowerCase();
    const mappedStatus =
      remoteStatus === 'success' || remoteStatus === 'succeeded'
        ? 'succeeded'
        : remoteStatus === 'failed' || remoteStatus === 'cancelled'
          ? 'failed'
          : 'pending';

    const amountMinor = parseMajorDecimalToMinor(data.amount);
    const currency = data.currency
      ? assertSupportedCurrency(data.currency)
      : 'ETB';

    return {
      providerCode: 'chapa',
      simulated: false,
      providerReference: data.tx_ref || providerReference,
      status: mappedStatus,
      amountMinor,
      currency,
      verifiedAt:
        mappedStatus === 'succeeded'
          ? data.created_at || new Date().toISOString()
          : null,
      failureReason:
        mappedStatus === 'failed'
          ? data.charge_response_message || 'Chapa payment failed'
          : null,
    };
  };

  const verifyPayment = async ({
    connection,
    credentials,
    providerReference,
    expectedAmountMinor,
    expectedCurrency,
  }) => {
    const lookedUp = await lookupPaymentStatus({
      connection,
      credentials,
      providerReference,
    });

    const normalizedExpectedCurrency = expectedCurrency
      ? assertSupportedCurrency(expectedCurrency)
      : lookedUp.currency;

    const amountMatches =
      expectedAmountMinor === undefined ||
      (lookedUp.amountMinor !== null &&
        lookedUp.amountMinor === expectedAmountMinor);
    const currencyMatches = lookedUp.currency === normalizedExpectedCurrency;

    return {
      ...lookedUp,
      amountMatches,
      currencyMatches,
    };
  };

  const parseWebhook = async ({ payload }) => {
    if (!payload || typeof payload !== 'object') {
      throw ApiError.badRequest('Chapa webhook payload must be a JSON object');
    }

    const providerReference = payload.tx_ref || payload.trx_ref;
    if (!providerReference) {
      throw ApiError.badRequest('Chapa webhook payload requires tx_ref');
    }

    const rawStatus = String(payload.status || '').toLowerCase();
    const normalizedStatus =
      rawStatus === 'success' || rawStatus === 'succeeded'
        ? 'succeeded'
        : rawStatus === 'failed' || rawStatus === 'cancelled'
          ? 'failed'
          : rawStatus || null;

    const amountMinor =
      payload.amount !== undefined
        ? parseMajorDecimalToMinor(payload.amount)
        : null;

    return {
      providerCode: 'chapa',
      simulated: false,
      eventId: String(
        payload.eventId ||
          payload.reference ||
          `${providerReference}:${normalizedStatus || 'event'}`
      ),
      providerReference: String(providerReference),
      eventType: String(payload.event || `charge.${normalizedStatus || 'update'}`),
      status: normalizedStatus,
      amountMinor,
      currency: payload.currency
        ? assertSupportedCurrency(payload.currency)
        : null,
    };
  };

  const verifyWebhookSignature = ({ headers, payload, rawBody, credentials }) => {
    assertHmacSha256Signature({
      headers,
      headerNames: ['x-chapa-signature', 'chapa-signature'],
      payload,
      rawBody,
      secret: credentials?.webhookSecret,
      providerLabel: 'Chapa',
    });
  };

  return {
    code: 'chapa',
    displayName: 'Chapa Payment Gateway (ETB Banks & Mobile Money)',
    kind: 'mobile_money',
    isSimulated: false,
    supportedCurrencies: ['ETB'],
    capabilities: {
      paymentInitiation: true,
      paymentVerification: true,
      statusLookup: true,
      balanceRetrieval: false,
      refunds: false,
      webhooks: true,
    },
    validateConnectionConfig,
    testConnection,
    initiatePayment,
    verifyPayment,
    lookupPaymentStatus,
    parseWebhook,
    verifyWebhookSignature,
  };
};
