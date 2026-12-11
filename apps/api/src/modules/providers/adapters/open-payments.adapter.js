import crypto from 'node:crypto';
import { z } from 'zod';
import ApiError from '../../../utils/ApiError.js';
import {
  assertSupportedCurrency,
  assertValidMinorAmount,
} from '../../../utils/money.js';
import { createOpenPaymentsHttpClient } from './open-payments.http.js';

export const normalizeWalletAddressUrl = (rawAddress) => {
  if (typeof rawAddress !== 'string' || !rawAddress.trim()) {
    throw ApiError.badRequest('Open Payments walletAddress is required');
  }

  const trimmed = rawAddress.trim();
  const candidate = trimmed.startsWith('$')
    ? `https://${trimmed.slice(1)}`
    : trimmed;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw ApiError.badRequest('walletAddress must be a valid URL or payment pointer');
  }

  const isLocalHost =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
    throw ApiError.badRequest(
      'Open Payments walletAddress must use https (http is allowed only for localhost testing)'
    );
  }

  return parsed.toString().replace(/\/+$/, '');
};

const configSchema = z
  .object({
    walletAddress: z.string().trim().min(1, 'walletAddress is required'),
    clientWalletAddress: z.string().trim().min(1).optional(),
    keyId: z.string().trim().min(1, 'keyId is required').max(128),
  })
  .strict();

const credentialsSchema = z
  .object({
    privateKeyPem: z.string().trim().min(1, 'privateKeyPem is required'),
  })
  .strict();

export const createOpenPaymentsAdapter = ({ fetchImpl = fetch } = {}) => {
  const httpClient = createOpenPaymentsHttpClient({ fetchImpl });

  const validateConnectionConfig = ({ config = {}, credentials = {} } = {}) => {
    const parsedConfig = configSchema.safeParse(config);
    if (!parsedConfig.success) {
      const details = parsedConfig.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'config',
        message: issue.message,
      }));
      throw ApiError.badRequest(
        'Invalid Open Payments provider configuration',
        details
      );
    }

    const parsedCreds = credentialsSchema.safeParse(credentials);
    if (!parsedCreds.success) {
      const details = parsedCreds.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'credentials',
        message: issue.message,
      }));
      throw ApiError.badRequest(
        'Invalid Open Payments provider credentials',
        details
      );
    }

    const walletAddress = normalizeWalletAddressUrl(
      parsedConfig.data.walletAddress
    );
    const clientWalletAddress = parsedConfig.data.clientWalletAddress
      ? normalizeWalletAddressUrl(parsedConfig.data.clientWalletAddress)
      : walletAddress;

    try {
      const keyObj = crypto.createPrivateKey(parsedCreds.data.privateKeyPem);
      if (keyObj.asymmetricKeyType !== 'ed25519') {
        throw new Error('Expected ed25519 private key');
      }
    } catch {
      throw ApiError.badRequest(
        'credentials.privateKeyPem must be a valid Ed25519 private key PEM'
      );
    }

    return {
      config: {
        walletAddress,
        clientWalletAddress,
        keyId: parsedConfig.data.keyId,
      },
      credentials: {
        privateKeyPem: parsedCreds.data.privateKeyPem,
      },
    };
  };

  const discoverWalletAddress = async (rawWalletAddress) => {
    const url = normalizeWalletAddressUrl(rawWalletAddress);
    const wallet = await httpClient.requestJson({
      method: 'GET',
      url,
    });

    if (
      !wallet ||
      typeof wallet.id !== 'string' ||
      typeof wallet.authServer !== 'string' ||
      typeof wallet.resourceServer !== 'string' ||
      typeof wallet.assetCode !== 'string' ||
      !Number.isInteger(wallet.assetScale)
    ) {
      throw new ApiError(
        502,
        'Open Payments wallet address response is missing required metadata'
      );
    }

    return {
      id: wallet.id.replace(/\/+$/, ''),
      publicName: wallet.publicName ?? null,
      authServer: wallet.authServer.replace(/\/+$/, ''),
      resourceServer: wallet.resourceServer.replace(/\/+$/, ''),
      assetCode: wallet.assetCode.toUpperCase(),
      assetScale: wallet.assetScale,
    };
  };

  const requestGrant = async ({
    authServer,
    clientWalletAddress,
    access,
    interact,
    signing,
  }) => {
    const grantBody = {
      access_token: { access },
      client: clientWalletAddress,
      ...(interact ? { interact } : {}),
    };

    return httpClient.requestJson({
      method: 'POST',
      url: authServer,
      body: grantBody,
      signing,
    });
  };

  const continueGrant = async ({
    continueUri,
    continueAccessToken,
    interactRef,
    signing,
  }) =>
    httpClient.requestJson({
      method: 'POST',
      url: continueUri,
      headers: {
        authorization: `GNAP ${continueAccessToken}`,
      },
      body: interactRef ? { interact_ref: interactRef } : {},
      signing,
    });

  const getSigningContext = (connection, credentials) => {
    if (!credentials?.privateKeyPem) {
      throw ApiError.badRequest(
        'Open Payments connection credentials are unavailable'
      );
    }

    return {
      keyId: connection.config.keyId,
      privateKeyPem: credentials.privateKeyPem,
      clientWalletAddress:
        connection.config.clientWalletAddress || connection.config.walletAddress,
    };
  };

  const testConnection = async ({ connection, credentials }) => {
    const wallet = await discoverWalletAddress(connection.config.walletAddress);
    const signing = getSigningContext(connection, credentials);

    const grant = await requestGrant({
      authServer: wallet.authServer,
      clientWalletAddress: signing.clientWalletAddress,
      access: [{ type: 'incoming-payment', actions: ['read'] }],
      signing,
    });

    if (!grant?.access_token?.value) {
      throw new ApiError(
        502,
        'Open Payments authServer did not return an access token'
      );
    }

    return {
      ok: true,
      providerCode: 'open_payments',
      simulated: false,
      status: 'reachable',
      checkedAt: new Date().toISOString(),
      wallet: {
        id: wallet.id,
        publicName: wallet.publicName,
        assetCode: wallet.assetCode,
        assetScale: wallet.assetScale,
      },
      message: 'Open Payments wallet discovery and GNAP grant succeeded',
    };
  };

  const initiatePayment = async ({
    connection,
    credentials,
    amountMinor,
    currency,
    reference,
    expiresAt,
  }) => {
    assertValidMinorAmount(amountMinor);
    const normalizedCurrency = assertSupportedCurrency(currency);

    const wallet = await discoverWalletAddress(connection.config.walletAddress);
    if (wallet.assetCode !== normalizedCurrency) {
      throw ApiError.badRequest(
        `Wallet assetCode "${wallet.assetCode}" does not match requested currency "${normalizedCurrency}"`
      );
    }

    const signing = getSigningContext(connection, credentials);
    const grant = await requestGrant({
      authServer: wallet.authServer,
      clientWalletAddress: signing.clientWalletAddress,
      access: [{ type: 'incoming-payment', actions: ['create', 'read'] }],
      signing,
    });

    const accessToken = grant?.access_token?.value;
    if (!accessToken) {
      throw new ApiError(
        502,
        'Open Payments authServer failed to issue incoming-payment grant token'
      );
    }

    const incomingPayment = await httpClient.requestJson({
      method: 'POST',
      url: `${wallet.resourceServer}/incoming-payments`,
      headers: {
        authorization: `GNAP ${accessToken}`,
      },
      body: {
        walletAddress: wallet.id,
        incomingAmount: {
          value: String(amountMinor),
          assetCode: wallet.assetCode,
          assetScale: wallet.assetScale,
        },
        ...(expiresAt ? { expiresAt } : {}),
        metadata: {
          description: reference || 'Jimma Open Pay collection',
        },
      },
      signing,
    });

    if (!incomingPayment?.id) {
      throw new ApiError(
        502,
        'Open Payments resourceServer did not return an incoming-payment ID'
      );
    }

    return {
      providerCode: 'open_payments',
      simulated: false,
      providerReference: incomingPayment.id,
      status: 'pending',
      checkoutUrl: incomingPayment.id,
      instructions:
        'Complete payment to the Open Payments incoming payment URL using an Open Payments-compatible wallet.',
      amountMinor,
      currency: wallet.assetCode,
      incomingPayment,
    };
  };

  const fetchIncomingPayment = async ({
    connection,
    credentials,
    providerReference,
  }) => {
    const wallet = await discoverWalletAddress(connection.config.walletAddress);
    const signing = getSigningContext(connection, credentials);

    const grant = await requestGrant({
      authServer: wallet.authServer,
      clientWalletAddress: signing.clientWalletAddress,
      access: [{ type: 'incoming-payment', actions: ['read'] }],
      signing,
    });

    const accessToken = grant?.access_token?.value;
    if (!accessToken) {
      throw new ApiError(
        502,
        'Open Payments authServer failed to issue incoming-payment read token'
      );
    }

    const incomingPayment = await httpClient.requestJson({
      method: 'GET',
      url: providerReference,
      headers: {
        authorization: `GNAP ${accessToken}`,
      },
      signing,
    });

    return { wallet, incomingPayment };
  };

  const evaluateIncomingPayment = ({
    incomingPayment,
    wallet,
    expectedAmountMinor,
    expectedCurrency,
  }) => {
    const receivedValue = BigInt(incomingPayment?.receivedAmount?.value ?? '0');
    const incomingValue = BigInt(incomingPayment?.incomingAmount?.value ?? '0');
    const receivedAssetCode = (
      incomingPayment?.receivedAmount?.assetCode ||
      incomingPayment?.incomingAmount?.assetCode ||
      wallet.assetCode
    ).toUpperCase();

    const completed = Boolean(incomingPayment?.completed);
    let status = 'pending';
    let failureReason = null;

    if (
      (incomingValue > 0n && receivedValue >= incomingValue) ||
      (completed && receivedValue > 0n && receivedValue >= incomingValue)
    ) {
      status = 'succeeded';
    } else if (completed && receivedValue < incomingValue) {
      status = 'failed';
      failureReason = 'Incoming payment completed with insufficient received amount';
    }

    const normalizedExpectedCurrency = expectedCurrency
      ? assertSupportedCurrency(expectedCurrency)
      : wallet.assetCode;

    const amountMatches =
      expectedAmountMinor === undefined
        ? true
        : status === 'succeeded'
          ? receivedValue === BigInt(expectedAmountMinor)
          : incomingValue === 0n || incomingValue === BigInt(expectedAmountMinor);
    const currencyMatches = receivedAssetCode === normalizedExpectedCurrency;

    return {
      providerCode: 'open_payments',
      simulated: false,
      providerReference: incomingPayment.id,
      status,
      amountMinor: Number(receivedValue),
      currency: receivedAssetCode,
      amountMatches,
      currencyMatches,
      verifiedAt: status === 'succeeded' ? new Date().toISOString() : null,
      failureReason,
    };
  };

  const lookupPaymentStatus = async ({
    connection,
    credentials,
    providerReference,
  }) => {
    const { wallet, incomingPayment } = await fetchIncomingPayment({
      connection,
      credentials,
      providerReference,
    });

    return evaluateIncomingPayment({ incomingPayment, wallet });
  };

  const verifyPayment = async ({
    connection,
    credentials,
    providerReference,
    expectedAmountMinor,
    expectedCurrency,
  }) => {
    const { wallet, incomingPayment } = await fetchIncomingPayment({
      connection,
      credentials,
      providerReference,
    });

    return evaluateIncomingPayment({
      incomingPayment,
      wallet,
      expectedAmountMinor,
      expectedCurrency,
    });
  };

  const createQuote = async ({
    connection,
    credentials,
    receiverIncomingPaymentUrl,
    debitAmount,
    receiveAmount,
  }) => {
    const wallet = await discoverWalletAddress(connection.config.walletAddress);
    const signing = getSigningContext(connection, credentials);

    const grant = await requestGrant({
      authServer: wallet.authServer,
      clientWalletAddress: signing.clientWalletAddress,
      access: [{ type: 'quote', actions: ['create', 'read'] }],
      signing,
    });

    return httpClient.requestJson({
      method: 'POST',
      url: `${wallet.resourceServer}/quotes`,
      headers: {
        authorization: `GNAP ${grant.access_token.value}`,
      },
      body: {
        walletAddress: wallet.id,
        receiver: receiverIncomingPaymentUrl,
        method: 'ilp',
        ...(debitAmount ? { debitAmount } : {}),
        ...(receiveAmount ? { receiveAmount } : {}),
      },
      signing,
    });
  };

  const createOutgoingPayment = async ({
    connection,
    credentials,
    quoteId,
    accessToken,
  }) => {
    const wallet = await discoverWalletAddress(connection.config.walletAddress);
    const signing = getSigningContext(connection, credentials);

    return httpClient.requestJson({
      method: 'POST',
      url: `${wallet.resourceServer}/outgoing-payments`,
      headers: {
        authorization: `GNAP ${accessToken}`,
      },
      body: {
        walletAddress: wallet.id,
        quoteId,
      },
      signing,
    });
  };

  return {
    code: 'open_payments',
    displayName: 'Open Payments (Interledger Standard Client)',
    kind: 'open_payments',
    isSimulated: false,
    supportedCurrencies: ['ETB'],
    capabilities: {
      paymentInitiation: true,
      paymentVerification: true,
      statusLookup: true,
      balanceRetrieval: false,
      refunds: false,
      webhooks: false,
    },
    validateConnectionConfig,
    discoverWalletAddress,
    requestGrant,
    continueGrant,
    testConnection,
    initiatePayment,
    lookupPaymentStatus,
    verifyPayment,
    createQuote,
    createOutgoingPayment,
  };
};
