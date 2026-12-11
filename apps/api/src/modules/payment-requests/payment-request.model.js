import mongoose from 'mongoose';

const paymentRequestSchema = new mongoose.Schema(
  {
    publicCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    mode: {
      type: String,
      enum: ['static', 'dynamic'],
      required: true,
    },
    purpose: {
      type: String,
      enum: ['checkout', 'care_fund', 'iqub_pot', 'personal_request'],
      default: 'checkout',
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
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      default: null,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
    },
    createdByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    receiverDisplayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    currency: {
      type: String,
      enum: ['ETB'],
      default: 'ETB',
      uppercase: true,
    },
    amountMinor: {
      type: Number,
      default: null,
    },
    targetAmountMinor: {
      type: Number,
      default: null,
    },
    allowMultiplePayments: {
      type: Boolean,
      default: false,
    },
    allowedConnectionIds: {
      type: [mongoose.Schema.Types.ObjectId],
      default: [],
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'cancelled', 'expired'],
      default: 'active',
    },
    collectedAmountMinor: {
      type: Number,
      default: 0,
    },
    successfulPaymentCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

paymentRequestSchema.index({ accountId: 1, status: 1 });
paymentRequestSchema.index({ workspaceId: 1, status: 1 });
paymentRequestSchema.index({ ownerUserId: 1, status: 1 });

export const computeEffectiveRequestStatus = (request, now = new Date()) => {
  if (
    request.status === 'active' &&
    request.expiresAt &&
    new Date(request.expiresAt) <= now
  ) {
    return 'expired';
  }
  return request.status;
};

export const buildPaymentLink = (clientBaseUrl, publicCode) => {
  const base = (clientBaseUrl || 'http://localhost:5173').replace(/\/+$/, '');
  return `${base}/pay/${publicCode}`;
};

export const buildQrPayload = (clientBaseUrl, publicCode) =>
  buildPaymentLink(clientBaseUrl, publicCode);

export const serializePaymentRequest = (request, { clientBaseUrl } = {}) => {
  if (!request) {
    return null;
  }

  const effectiveStatus = computeEffectiveRequestStatus(request);
  const paymentLink = buildPaymentLink(clientBaseUrl, request.publicCode);

  return {
    id: String(request._id ?? request.id),
    publicCode: request.publicCode,
    mode: request.mode,
    purpose: request.purpose,
    ownerType: request.ownerType,
    ownerUserId: request.ownerUserId ? String(request.ownerUserId) : null,
    workspaceId: request.workspaceId ? String(request.workspaceId) : null,
    accountId: String(request.accountId),
    createdByUserId: String(request.createdByUserId),
    title: request.title,
    description: request.description ?? '',
    receiverDisplayName: request.receiverDisplayName,
    currency: request.currency,
    amountMinor: request.amountMinor ?? null,
    targetAmountMinor: request.targetAmountMinor ?? null,
    allowMultiplePayments: Boolean(request.allowMultiplePayments),
    allowedConnectionIds: Array.isArray(request.allowedConnectionIds)
      ? request.allowedConnectionIds.map(String)
      : [],
    expiresAt: request.expiresAt ?? null,
    status: effectiveStatus,
    collectedAmountMinor: request.collectedAmountMinor ?? 0,
    successfulPaymentCount: request.successfulPaymentCount ?? 0,
    paymentLink,
    qrPayload: buildQrPayload(clientBaseUrl, request.publicCode),
    createdAt: request.createdAt ?? null,
    updatedAt: request.updatedAt ?? null,
  };
};

export const serializePublicCheckoutRequest = (
  request,
  { clientBaseUrl, availableProviders = [], paymentOptions = [] } = {}
) => {
  if (!request) {
    return null;
  }

  const effectiveStatus = computeEffectiveRequestStatus(request);

  return {
    publicCode: request.publicCode,
    mode: request.mode,
    purpose: request.purpose,
    title: request.title,
    description: request.description ?? '',
    receiverDisplayName: request.receiverDisplayName,
    currency: request.currency,
    amountMinor: request.amountMinor ?? null,
    allowMultiplePayments: Boolean(request.allowMultiplePayments),
    expiresAt: request.expiresAt ?? null,
    status: effectiveStatus,
    paymentLink: buildPaymentLink(clientBaseUrl, request.publicCode),
    paymentOptions,
    availableProviders,
  };
};

const PaymentRequest =
  mongoose.models.PaymentRequest ||
  mongoose.model('PaymentRequest', paymentRequestSchema);

export default PaymentRequest;
