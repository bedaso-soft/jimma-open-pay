import mongoose from 'mongoose';

const webhookEventSchema = new mongoose.Schema(
  {
    providerCode: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    eventId: {
      type: String,
      required: true,
      trim: true,
    },
    providerReference: {
      type: String,
      required: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      default: null,
    },
    amountMinor: {
      type: Number,
      default: null,
    },
    currency: {
      type: String,
      default: null,
    },
    isSimulated: {
      type: Boolean,
      required: true,
      default: false,
    },
    processingStatus: {
      type: String,
      enum: ['processed', 'duplicate', 'ignored', 'failed'],
      required: true,
    },
    paymentAttemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentAttempt',
      default: null,
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      default: null,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      default: null,
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    receivedAt: {
      type: Date,
      required: true,
    },
    processedAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

webhookEventSchema.index({ providerCode: 1, eventId: 1 }, { unique: true });
webhookEventSchema.index({ workspaceId: 1, receivedAt: -1 });
webhookEventSchema.index({ accountId: 1, receivedAt: -1 });

export const serializeWebhookEvent = (event) => {
  if (!event) {
    return null;
  }

  return {
    id: String(event._id ?? event.id),
    providerCode: event.providerCode,
    eventId: event.eventId,
    providerReference: event.providerReference,
    eventType: event.eventType,
    status: event.status ?? null,
    amountMinor: event.amountMinor ?? null,
    currency: event.currency ?? null,
    isSimulated: Boolean(event.isSimulated),
    processingStatus: event.processingStatus,
    paymentAttemptId: event.paymentAttemptId
      ? String(event.paymentAttemptId)
      : null,
    transactionId: event.transactionId ? String(event.transactionId) : null,
    accountId: event.accountId ? String(event.accountId) : null,
    workspaceId: event.workspaceId ? String(event.workspaceId) : null,
    errorMessage: event.errorMessage ?? null,
    receivedAt: event.receivedAt,
    processedAt: event.processedAt,
  };
};

const WebhookEvent =
  mongoose.models.WebhookEvent ||
  mongoose.model('WebhookEvent', webhookEventSchema);

export default WebhookEvent;
