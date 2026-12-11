import mongoose from 'mongoose';

const paymentAttemptSchema = new mongoose.Schema(
  {
    paymentRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentRequest',
      required: true,
    },
    publicCode: {
      type: String,
      required: true,
      trim: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      default: null,
    },
    connectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProviderConnection',
      required: true,
    },
    providerCode: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    senderProviderCode: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    senderWalletAddress: {
      type: String,
      trim: true,
      default: null,
    },
    destinationConnectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProviderConnection',
      default: null,
    },
    destinationProviderCode: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    destinationLabel: {
      type: String,
      trim: true,
      default: null,
    },
    routeType: {
      type: String,
      enum: ['direct', 'interledger_open_payments', 'chapa_gateway'],
      default: 'direct',
    },
    isSimulated: {
      type: Boolean,
      required: true,
      default: false,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
    },
    providerReference: {
      type: String,
      default: null,
      trim: true,
    },
    amountMinor: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      enum: ['ETB'],
      default: 'ETB',
      uppercase: true,
    },
    status: {
      type: String,
      enum: ['initiated', 'pending', 'succeeded', 'failed', 'expired'],
      default: 'initiated',
    },
    checkoutUrl: {
      type: String,
      default: null,
    },
    instructions: {
      type: String,
      default: null,
    },
    payerLabel: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    guestTokenHash: {
      type: String,
      required: true,
      select: false,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedAmountMinor: {
      type: Number,
      default: null,
    },
    verifiedCurrency: {
      type: String,
      default: null,
    },
    verificationSource: {
      type: String,
      enum: ['provider_api', 'webhook', null],
      default: null,
    },
    failureReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

paymentAttemptSchema.index(
  { paymentRequestId: 1, idempotencyKey: 1 },
  { unique: true }
);
paymentAttemptSchema.index({ providerReference: 1 });
paymentAttemptSchema.index({ accountId: 1, createdAt: -1 });

export const serializePaymentAttempt = (attempt) => {
  if (!attempt) {
    return null;
  }

  const destinationConnectionId = String(
    attempt.destinationConnectionId ?? attempt.connectionId
  );
  const destinationProviderCode =
    attempt.destinationProviderCode || attempt.providerCode;
  const senderProviderCode =
    attempt.senderProviderCode || destinationProviderCode;

  return {
    id: String(attempt._id ?? attempt.id),
    paymentRequestId: String(attempt.paymentRequestId),
    publicCode: attempt.publicCode,
    accountId: String(attempt.accountId),
    workspaceId: attempt.workspaceId ? String(attempt.workspaceId) : null,
    connectionId: destinationConnectionId,
    providerCode: destinationProviderCode,
    routeType: attempt.routeType || 'direct',
    senderMethod: {
      providerCode: senderProviderCode,
      walletAddress: attempt.senderWalletAddress ?? null,
    },
    destination: {
      accountId: String(attempt.accountId),
      connectionId: destinationConnectionId,
      providerCode: destinationProviderCode,
      label: attempt.destinationLabel ?? null,
    },
    isSimulated: Boolean(attempt.isSimulated),
    idempotencyKey: attempt.idempotencyKey,
    providerReference: attempt.providerReference ?? null,
    amountMinor: attempt.amountMinor,
    currency: attempt.currency,
    status: attempt.status,
    checkoutUrl: attempt.checkoutUrl ?? null,
    instructions: attempt.instructions ?? null,
    payerLabel: attempt.payerLabel ?? null,
    verifiedAt: attempt.verifiedAt ?? null,
    verifiedAmountMinor: attempt.verifiedAmountMinor ?? null,
    verifiedCurrency: attempt.verifiedCurrency ?? null,
    verificationSource: attempt.verificationSource ?? null,
    failureReason: attempt.failureReason ?? null,
    createdAt: attempt.createdAt ?? null,
    updatedAt: attempt.updatedAt ?? null,
  };
};

const PaymentAttempt =
  mongoose.models.PaymentAttempt ||
  mongoose.model('PaymentAttempt', paymentAttemptSchema);

export default PaymentAttempt;
