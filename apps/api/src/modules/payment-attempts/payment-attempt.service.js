import crypto from 'node:crypto';
import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import defaultLogger from '../../utils/logger.js';
import { assertValidMinorAmount } from '../../utils/money.js';
import { PERMISSIONS } from '../memberships/permissions.js';
import { assertAdapterCapability } from '../providers/adapters/provider-adapter.interface.js';
import { normalizeWalletAddressUrl } from '../providers/adapters/open-payments.adapter.js';
import {
  computeEffectiveRequestStatus,
  serializePublicCheckoutRequest,
} from '../payment-requests/payment-request.model.js';
import {
  buildCheckoutPaymentOptions,
  resolvePaymentRoute,
} from './payment-router.js';
import PaymentAttempt, {
  serializePaymentAttempt,
} from './payment-attempt.model.js';

const hashGuestToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

export const createPaymentAttemptRepository = () => ({
  isValidId(id) {
    return mongoose.Types.ObjectId.isValid(id);
  },

  async create(data) {
    const doc = await PaymentAttempt.create(data);
    return doc.toObject();
  },

  async findById(id, { includeGuestTokenHash = false } = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    const query = PaymentAttempt.findById(id);
    if (includeGuestTokenHash) {
      query.select('+guestTokenHash');
    }
    return query.lean();
  },

  async findByRequestAndIdempotencyKey(paymentRequestId, idempotencyKey) {
    return PaymentAttempt.findOne({
      paymentRequestId,
      idempotencyKey,
    }).lean();
  },

  async findByProviderReference(providerCode, providerReference) {
    return PaymentAttempt.findOne({
      providerCode: providerCode.toLowerCase(),
      providerReference,
    }).lean();
  },

  async listByRequestId(paymentRequestId) {
    return PaymentAttempt.find({ paymentRequestId })
      .sort({ createdAt: -1 })
      .lean();
  },

  async listByAccount(accountId, { providerCode } = {}) {
    const filter = { accountId };
    if (providerCode) {
      filter.providerCode = providerCode.toLowerCase();
    }
    return PaymentAttempt.find(filter).sort({ createdAt: -1 }).lean();
  },

  async transitionPendingToSucceeded(
    id,
    { verifiedAt, verifiedAmountMinor, verifiedCurrency, verificationSource }
  ) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return PaymentAttempt.findOneAndUpdate(
      { _id: id, status: { $in: ['initiated', 'pending'] } },
      {
        status: 'succeeded',
        verifiedAt,
        verifiedAmountMinor,
        verifiedCurrency,
        verificationSource,
        failureReason: null,
      },
      { new: true }
    ).lean();
  },

  async transitionPendingToFailed(id, { failureReason, verificationSource }) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return PaymentAttempt.findOneAndUpdate(
      { _id: id, status: { $in: ['initiated', 'pending'] } },
      {
        status: 'failed',
        failureReason,
        verificationSource,
      },
      { new: true }
    ).lean();
  },
});

export const createPaymentAttemptService = ({
  env,
  paymentAttemptRepository = createPaymentAttemptRepository(),
  paymentRequestRepository,
  paymentRequestService,
  providerConnectionRepository,
  providerRegistry,
  credentialCipher,
  transactionService,
  receiptService,
  logger = defaultLogger,
}) => {
  const clientBaseUrl = env.ALLOWED_ORIGINS?.[0] || 'http://localhost:5173';

  const decryptConnectionCredentials = (connectionWithCreds) => {
    if (!connectionWithCreds?.encryptedCredentials || !credentialCipher) {
      return {};
    }
    return credentialCipher.decryptJson(connectionWithCreds.encryptedCredentials);
  };

  const getEligibleProvidersForRequest = async (request) => {
    const accountConnections = await providerConnectionRepository.listByScope({
      accountId: String(request.accountId),
    });

    const allowedSet =
      Array.isArray(request.allowedConnectionIds) &&
      request.allowedConnectionIds.length > 0
        ? new Set(request.allowedConnectionIds.map(String))
        : null;

    const eligible = [];
    for (const conn of accountConnections) {
      if (conn.status !== 'active') {
        continue;
      }

      if (allowedSet && !allowedSet.has(String(conn._id ?? conn.id))) {
        continue;
      }

      if (!providerRegistry.has(conn.providerCode)) {
        continue;
      }

      const adapter = providerRegistry.get(conn.providerCode);
      if (adapter.isSimulated && !env.ALLOW_MOCK_PROVIDER) {
        continue;
      }

      if (!adapter.capabilities.paymentInitiation) {
        continue;
      }

      eligible.push({
        connection: conn,
        adapter,
        publicSummary: {
          connectionId: String(conn._id ?? conn.id),
          providerCode: conn.providerCode,
          label: conn.label,
          kind: adapter.kind,
          isSimulated: Boolean(conn.isSimulated),
        },
      });
    }

    return eligible;
  };

  const getPublicCheckout = async ({ publicCode }) => {
    const request = await paymentRequestRepository.findByPublicCode(publicCode);
    if (!request) {
      throw ApiError.notFound('Payment checkout link not found');
    }

    const eligible = await getEligibleProvidersForRequest(request);
    const paymentOptions = buildCheckoutPaymentOptions({
      eligibleDestinations: eligible,
    });

    return serializePublicCheckoutRequest(request, {
      clientBaseUrl,
      paymentOptions,
      availableProviders: eligible.map((item) => item.publicSummary),
    });
  };

  const initiateAttempt = async ({
    publicCode,
    connectionId,
    destinationConnectionId,
    senderProviderCode,
    senderWalletAddress = null,
    routeKey,
    amountMinor,
    payerLabel = null,
    idempotencyKey,
    requestedOutcome,
  }) => {
    if (!idempotencyKey || idempotencyKey.trim().length < 4) {
      throw ApiError.badRequest(
        'An idempotencyKey (via Idempotency-Key header or body) is required'
      );
    }

    const request = await paymentRequestRepository.findByPublicCode(publicCode);
    if (!request) {
      throw ApiError.notFound('Payment checkout link not found');
    }

    const effectiveStatus = computeEffectiveRequestStatus(request);
    if (effectiveStatus !== 'active') {
      throw ApiError.conflict(
        `Payment request is ${effectiveStatus} and cannot accept new attempts`
      );
    }

    let resolvedAmountMinor;
    if (request.mode === 'dynamic' && request.amountMinor !== null) {
      if (
        amountMinor !== undefined &&
        amountMinor !== request.amountMinor
      ) {
        throw ApiError.badRequest(
          'Fixed dynamic payment request amount cannot be modified by the payer'
        );
      }
      resolvedAmountMinor = request.amountMinor;
    } else {
      if (amountMinor === undefined || amountMinor === null) {
        throw ApiError.badRequest(
          'amountMinor (positive integer in minor units) is required for this payment'
        );
      }
      resolvedAmountMinor = assertValidMinorAmount(amountMinor);
    }

    const eligible = await getEligibleProvidersForRequest(request);
    const { option: resolvedRoute, matchedDestination } = resolvePaymentRoute({
      eligibleDestinations: eligible,
      senderProviderCode,
      destinationConnectionId,
      connectionId,
      routeKey,
    });

    const normalizedSenderWallet = senderWalletAddress
      ? resolvedRoute.senderProviderCode === 'open_payments'
        ? normalizeWalletAddressUrl(senderWalletAddress)
        : senderWalletAddress.trim()
      : null;

    const requestId = String(request._id ?? request.id);
    const normalizedIdempotencyKey = idempotencyKey.trim();

    const existingAttempt =
      await paymentAttemptRepository.findByRequestAndIdempotencyKey(
        requestId,
        normalizedIdempotencyKey
      );
    if (existingAttempt) {
      const existingDestId = String(
        existingAttempt.destinationConnectionId ?? existingAttempt.connectionId
      );
      const existingSenderCode =
        existingAttempt.senderProviderCode || existingAttempt.providerCode;
      if (
        existingDestId !== String(resolvedRoute.destinationConnectionId) ||
        existingSenderCode !== resolvedRoute.senderProviderCode ||
        existingAttempt.amountMinor !== resolvedAmountMinor
      ) {
        throw ApiError.conflict(
          'Idempotency key was already used with different payment parameters'
        );
      }

      return {
        attempt: serializePaymentAttempt(existingAttempt),
        attemptAccessToken: null,
        idempotentReplay: true,
        simulated: Boolean(existingAttempt.isSimulated),
      };
    }

    const { connection, adapter } = matchedDestination;
    assertAdapterCapability(adapter, 'paymentInitiation');

    const connectionWithCreds = await providerConnectionRepository.findById(
      String(connection._id ?? connection.id),
      { includeCredentials: true }
    );
    const credentials = decryptConnectionCredentials(connectionWithCreds);

    const providerResult = await adapter.initiatePayment({
      connection,
      credentials,
      amountMinor: resolvedAmountMinor,
      currency: request.currency,
      reference: `${request.publicCode}:${normalizedIdempotencyKey}`,
      idempotencyKey: normalizedIdempotencyKey,
      expiresAt: request.expiresAt
        ? new Date(request.expiresAt).toISOString()
        : undefined,
      requestedOutcome:
        connection.isSimulated && env.ALLOW_MOCK_PROVIDER
          ? requestedOutcome
          : undefined,
    });

    const attemptAccessToken = crypto.randomBytes(24).toString('base64url');
    const guestTokenHash = hashGuestToken(attemptAccessToken);

    // An initiated attempt never enters 'succeeded' directly from initiation;
    // authoritative provider verification transitions it to 'succeeded'.
    const initialStatus =
      providerResult.status === 'failed' ? 'failed' : 'pending';

    const created = await paymentAttemptRepository.create({
      paymentRequestId: requestId,
      publicCode: request.publicCode,
      accountId: String(request.accountId),
      workspaceId: request.workspaceId ? String(request.workspaceId) : null,
      connectionId: resolvedRoute.destinationConnectionId,
      providerCode: resolvedRoute.destinationProviderCode,
      senderProviderCode: resolvedRoute.senderProviderCode,
      senderWalletAddress: normalizedSenderWallet,
      destinationConnectionId: resolvedRoute.destinationConnectionId,
      destinationProviderCode: resolvedRoute.destinationProviderCode,
      destinationLabel: connection.label,
      routeType: resolvedRoute.routeType,
      isSimulated: Boolean(adapter.isSimulated),
      idempotencyKey: normalizedIdempotencyKey,
      providerReference: providerResult.providerReference ?? null,
      amountMinor: resolvedAmountMinor,
      currency: request.currency,
      status: initialStatus,
      checkoutUrl: providerResult.checkoutUrl ?? null,
      instructions: providerResult.instructions ?? null,
      payerLabel: payerLabel?.trim() || null,
      guestTokenHash,
      failureReason:
        initialStatus === 'failed'
          ? providerResult.failureReason || 'Provider declined payment initiation'
          : null,
    });

    logger.info('Payment attempt initiated', {
      attemptId: String(created._id ?? created.id),
      paymentRequestId: requestId,
      senderProviderCode: resolvedRoute.senderProviderCode,
      destinationProviderCode: resolvedRoute.destinationProviderCode,
      routeType: resolvedRoute.routeType,
      isSimulated: Boolean(adapter.isSimulated),
      amountMinor: resolvedAmountMinor,
      currency: request.currency,
    });

    return {
      attempt: serializePaymentAttempt(created),
      attemptAccessToken,
      idempotentReplay: false,
      simulated: Boolean(created.isSimulated),
    };
  };

  const resolveAuthorizedAttempt = async ({
    publicCode,
    attemptId,
    attemptToken,
    userId,
  }) => {
    if (!paymentAttemptRepository.isValidId(attemptId)) {
      throw ApiError.badRequest('Invalid payment attempt identifier');
    }

    const attempt = await paymentAttemptRepository.findById(attemptId, {
      includeGuestTokenHash: true,
    });
    if (!attempt || attempt.publicCode !== publicCode) {
      throw ApiError.notFound('Payment attempt not found');
    }

    if (
      attemptToken &&
      hashGuestToken(attemptToken) === attempt.guestTokenHash
    ) {
      return attempt;
    }

    if (userId) {
      await paymentRequestService.assertRequestAccess({
        requestId: String(attempt.paymentRequestId),
        userId,
        requiredWorkspacePermission: PERMISSIONS.PAYMENTS_READ,
      });
      return attempt;
    }

    throw ApiError.unauthorized(
      'Valid attempt access token or authenticated workspace authorization is required'
    );
  };

  const getAttemptStatus = async ({
    publicCode,
    attemptId,
    attemptToken,
    userId,
  }) => {
    const attempt = await resolveAuthorizedAttempt({
      publicCode,
      attemptId,
      attemptToken,
      userId,
    });

    return {
      attempt: serializePaymentAttempt(attempt),
      simulated: Boolean(attempt.isSimulated),
    };
  };

  const verifyAttempt = async ({
    publicCode,
    attemptId,
    attemptToken,
    userId,
    mockOutcome,
  }) => {
    const attempt = await resolveAuthorizedAttempt({
      publicCode,
      attemptId,
      attemptToken,
      userId,
    });

    if (attempt.status === 'succeeded') {
      let ledger = { transaction: null, receipt: null };
      if (transactionService) {
        const reqDoc = await paymentRequestRepository.findById(
          String(attempt.paymentRequestId)
        );
        if (reqDoc) {
          ledger = await transactionService.recordVerifiedPayment({
            attempt,
            request: reqDoc,
            verificationSource: attempt.verificationSource || 'provider_api',
          });
        }
      }
      return {
        attempt: serializePaymentAttempt(attempt),
        transaction: ledger.transaction,
        receipt: ledger.receipt,
        alreadyVerified: true,
        simulated: Boolean(attempt.isSimulated),
      };
    }

    if (attempt.status === 'failed' || attempt.status === 'expired') {
      return {
        attempt: serializePaymentAttempt(attempt),
        alreadyVerified: false,
        simulated: Boolean(attempt.isSimulated),
      };
    }

    const request = await paymentRequestRepository.findById(
      String(attempt.paymentRequestId)
    );
    if (!request) {
      throw ApiError.notFound('Parent payment request not found');
    }

    const connection = await providerConnectionRepository.findById(
      String(attempt.connectionId),
      { includeCredentials: true }
    );
    if (!connection) {
      throw ApiError.notFound('Provider connection not found');
    }

    const adapter = providerRegistry.get(attempt.providerCode);
    assertAdapterCapability(adapter, 'paymentVerification');

    const credentials = decryptConnectionCredentials(connection);

    const verification = await adapter.verifyPayment({
      connection,
      credentials,
      providerReference: attempt.providerReference,
      expectedAmountMinor: attempt.amountMinor,
      expectedCurrency: attempt.currency,
      forceOutcome:
        connection.isSimulated && env.ALLOW_MOCK_PROVIDER
          ? mockOutcome
          : undefined,
    });

    if (
      !verification.currencyMatches ||
      (verification.status === 'succeeded' && !verification.amountMatches)
    ) {
      await paymentAttemptRepository.transitionPendingToFailed(
        String(attempt._id ?? attempt.id),
        {
          failureReason: 'Provider verified amount or currency mismatch',
          verificationSource: 'provider_api',
        }
      );
      throw ApiError.conflict(
        'Provider verified amount or currency does not match payment attempt'
      );
    }

    if (verification.status === 'succeeded') {
      const updatedAttempt =
        await paymentAttemptRepository.transitionPendingToSucceeded(
          String(attempt._id ?? attempt.id),
          {
            verifiedAt: verification.verifiedAt
              ? new Date(verification.verifiedAt)
              : new Date(),
            verifiedAmountMinor: verification.amountMinor,
            verifiedCurrency: verification.currency,
            verificationSource: 'provider_api',
          }
        );

      if (updatedAttempt) {
        await paymentRequestRepository.recordVerifiedPayment(
          String(request._id ?? request.id),
          {
            amountMinor: attempt.amountMinor,
            markCompleted: !request.allowMultiplePayments,
          }
        );
      }

      const finalAttempt =
        updatedAttempt ||
        (await paymentAttemptRepository.findById(
          String(attempt._id ?? attempt.id)
        ));

      let ledger = { transaction: null, receipt: null };
      if (transactionService) {
        ledger = await transactionService.recordVerifiedPayment({
          attempt: finalAttempt,
          request,
          verificationSource: 'provider_api',
        });
      }

      logger.info('Payment attempt verified as succeeded', {
        attemptId: String(finalAttempt._id ?? finalAttempt.id),
        paymentRequestId: String(request._id ?? request.id),
        providerCode: attempt.providerCode,
        isSimulated: Boolean(attempt.isSimulated),
        amountMinor: attempt.amountMinor,
        currency: attempt.currency,
      });

      return {
        attempt: serializePaymentAttempt(finalAttempt),
        transaction: ledger.transaction,
        receipt: ledger.receipt,
        alreadyVerified: !updatedAttempt,
        simulated: Boolean(finalAttempt.isSimulated),
      };
    }

    if (verification.status === 'failed') {
      const failedAttempt =
        await paymentAttemptRepository.transitionPendingToFailed(
          String(attempt._id ?? attempt.id),
          {
            failureReason:
              verification.failureReason || 'Provider verification declined payment',
            verificationSource: 'provider_api',
          }
        );

      const finalAttempt =
        failedAttempt ||
        (await paymentAttemptRepository.findById(
          String(attempt._id ?? attempt.id)
        ));

      return {
        attempt: serializePaymentAttempt(finalAttempt),
        alreadyVerified: false,
        simulated: Boolean(finalAttempt.isSimulated),
      };
    }

    return {
      attempt: serializePaymentAttempt(attempt),
      alreadyVerified: false,
      simulated: Boolean(attempt.isSimulated),
    };
  };

  const listAttemptsForRequest = async ({ requestId, userId }) => {
    await paymentRequestService.assertRequestAccess({
      requestId,
      userId,
      requiredWorkspacePermission: PERMISSIONS.PAYMENTS_READ,
    });

    const attempts = await paymentAttemptRepository.listByRequestId(requestId);
    return attempts.map(serializePaymentAttempt);
  };

  const getAttemptReceipt = async ({
    publicCode,
    attemptId,
    attemptToken,
    userId,
  }) => {
    const attempt = await resolveAuthorizedAttempt({
      publicCode,
      attemptId,
      attemptToken,
      userId,
    });

    if (attempt.status !== 'succeeded') {
      throw ApiError.conflict(
        'Receipt is only available after payment verification succeeds'
      );
    }

    if (!receiptService) {
      throw ApiError.internal('Receipt service is not configured');
    }

    const receipt = await receiptService.getGuestAttemptReceipt({
      attemptId: String(attempt._id ?? attempt.id),
    });

    return {
      receipt,
      simulated: Boolean(attempt.isSimulated),
    };
  };

  return {
    getPublicCheckout,
    initiateAttempt,
    getAttemptStatus,
    verifyAttempt,
    listAttemptsForRequest,
    getAttemptReceipt,
  };
};
