import mongoose from 'mongoose';

const receiptSchema = new mongoose.Schema(
  {
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      required: true,
      unique: true,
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
    receiverDisplayName: {
      type: String,
      required: true,
    },
    requestTitle: {
      type: String,
      required: true,
    },
    purpose: {
      type: String,
      required: true,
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
    providerCode: {
      type: String,
      required: true,
    },
    senderProviderCode: {
      type: String,
      default: null,
    },
    destinationProviderCode: {
      type: String,
      default: null,
    },
    destinationLabel: {
      type: String,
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
    },
    isSimulated: {
      type: Boolean,
      required: true,
      default: false,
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
    issuedAt: {
      type: Date,
      required: true,
    },
    payerLabel: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ['issued', 'voided'],
      default: 'issued',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

receiptSchema.index({ accountId: 1, issuedAt: -1 });
receiptSchema.index({ workspaceId: 1, issuedAt: -1 });
receiptSchema.index({ ownerUserId: 1, issuedAt: -1 });

export const serializeReceipt = (receipt) => {
  if (!receipt) {
    return null;
  }

  const destinationProviderCode =
    receipt.destinationProviderCode || receipt.providerCode;
  const senderProviderCode =
    receipt.senderProviderCode || destinationProviderCode;

  return {
    id: String(receipt._id ?? receipt.id),
    receiptNumber: receipt.receiptNumber,
    transactionId: String(receipt.transactionId),
    paymentAttemptId: String(receipt.paymentAttemptId),
    paymentRequestId: String(receipt.paymentRequestId),
    accountId: String(receipt.accountId),
    workspaceId: receipt.workspaceId ? String(receipt.workspaceId) : null,
    ownerType: receipt.ownerType,
    ownerUserId: receipt.ownerUserId ? String(receipt.ownerUserId) : null,
    receiverDisplayName: receipt.receiverDisplayName,
    requestTitle: receipt.requestTitle,
    purpose: receipt.purpose,
    amountMinor: receipt.amountMinor,
    currency: receipt.currency,
    providerCode: destinationProviderCode,
    routeType: receipt.routeType || 'direct',
    senderMethod: {
      providerCode: senderProviderCode,
    },
    destination: {
      providerCode: destinationProviderCode,
      label: receipt.destinationLabel ?? null,
    },
    providerReference: receipt.providerReference,
    isSimulated: Boolean(receipt.isSimulated),
    verificationSource: receipt.verificationSource,
    verifiedAt: receipt.verifiedAt,
    issuedAt: receipt.issuedAt,
    payerLabel: receipt.payerLabel ?? null,
    status: receipt.status,
  };
};

export const serializeGuestReceipt = (receipt) => {
  if (!receipt) {
    return null;
  }

  const destinationProviderCode =
    receipt.destinationProviderCode || receipt.providerCode;
  const senderProviderCode =
    receipt.senderProviderCode || destinationProviderCode;

  return {
    receiptNumber: receipt.receiptNumber,
    transactionId: String(receipt.transactionId),
    paymentAttemptId: String(receipt.paymentAttemptId),
    receiverDisplayName: receipt.receiverDisplayName,
    requestTitle: receipt.requestTitle,
    purpose: receipt.purpose,
    amountMinor: receipt.amountMinor,
    currency: receipt.currency,
    providerCode: destinationProviderCode,
    routeType: receipt.routeType || 'direct',
    senderMethod: {
      providerCode: senderProviderCode,
    },
    destination: {
      providerCode: destinationProviderCode,
      label: receipt.destinationLabel ?? null,
    },
    providerReference: receipt.providerReference,
    isSimulated: Boolean(receipt.isSimulated),
    verificationSource: receipt.verificationSource,
    verifiedAt: receipt.verifiedAt,
    issuedAt: receipt.issuedAt,
    payerLabel: receipt.payerLabel ?? null,
    status: receipt.status,
  };
};

const Receipt =
  mongoose.models.Receipt || mongoose.model('Receipt', receiptSchema);

export default Receipt;
