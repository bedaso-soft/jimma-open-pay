import mongoose from 'mongoose';

const refundEntrySchema = new mongoose.Schema(
  {
    refundReference: { type: String, required: true, trim: true },
    amountMinor: { type: Number, required: true },
    reason: { type: String, trim: true, default: null },
    refundedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    refundedAt: { type: Date, required: true },
  },
  { _id: false }
);

const transactionSchema = new mongoose.Schema(
  {
    transactionReference: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    paymentAttemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentAttempt',
      required: true,
      unique: true,
    },
    paymentRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentRequest',
      required: true,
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
    ownerType: {
      type: String,
      enum: ['user', 'workspace'],
      required: true,
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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
    providerReference: {
      type: String,
      required: true,
      trim: true,
    },
    isSimulated: {
      type: Boolean,
      required: true,
      default: false,
    },
    amountMinor: {
      type: Number,
      required: true,
    },
    providerFeeMinor: {
      type: Number,
      default: 0,
    },
    netAmountMinor: {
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
      enum: ['verified', 'reversed', 'refunded'],
      default: 'verified',
    },
    refundedAmountMinor: {
      type: Number,
      default: 0,
      min: 0,
    },
    refunds: {
      type: [refundEntrySchema],
      default: [],
    },
    verificationSource: {
      type: String,
      enum: ['provider_api', 'webhook'],
      required: true,
    },
    verifiedAt: {
      type: Date,
      required: true,
    },
    payerLabel: {
      type: String,
      default: null,
    },
    receiptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Receipt',
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

transactionSchema.index({ accountId: 1, verifiedAt: -1 });
transactionSchema.index({ workspaceId: 1, verifiedAt: -1 });
transactionSchema.index({ ownerUserId: 1, verifiedAt: -1 });
transactionSchema.index({ providerCode: 1, providerReference: 1 });

export const serializeTransaction = (tx) => {
  if (!tx) {
    return null;
  }

  const destinationConnectionId = String(
    tx.destinationConnectionId ?? tx.connectionId
  );
  const destinationProviderCode = tx.destinationProviderCode || tx.providerCode;
  const senderProviderCode = tx.senderProviderCode || destinationProviderCode;

  return {
    id: String(tx._id ?? tx.id),
    transactionReference: tx.transactionReference,
    paymentAttemptId: String(tx.paymentAttemptId),
    paymentRequestId: String(tx.paymentRequestId),
    accountId: String(tx.accountId),
    workspaceId: tx.workspaceId ? String(tx.workspaceId) : null,
    ownerType: tx.ownerType,
    ownerUserId: tx.ownerUserId ? String(tx.ownerUserId) : null,
    connectionId: destinationConnectionId,
    providerCode: destinationProviderCode,
    routeType: tx.routeType || 'direct',
    senderMethod: {
      providerCode: senderProviderCode,
    },
    destination: {
      accountId: String(tx.accountId),
      connectionId: destinationConnectionId,
      providerCode: destinationProviderCode,
      label: tx.destinationLabel ?? null,
    },
    providerReference: tx.providerReference,
    isSimulated: Boolean(tx.isSimulated),
    amountMinor: tx.amountMinor,
    refundedAmountMinor: tx.refundedAmountMinor ?? 0,
    refunds: Array.isArray(tx.refunds) ? tx.refunds : [],
    providerFeeMinor: tx.providerFeeMinor ?? 0,
    netAmountMinor: tx.netAmountMinor,
    currency: tx.currency,
    status: tx.status,
    verificationSource: tx.verificationSource,
    verifiedAt: tx.verifiedAt,
    payerLabel: tx.payerLabel ?? null,
    receiptId: tx.receiptId ? String(tx.receiptId) : null,
    createdAt: tx.createdAt ?? null,
  };
};

const Transaction =
  mongoose.models.Transaction ||
  mongoose.model('Transaction', transactionSchema);

export default Transaction;
