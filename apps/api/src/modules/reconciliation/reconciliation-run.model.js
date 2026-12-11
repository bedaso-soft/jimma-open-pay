import mongoose from 'mongoose';

const reconciliationItemSchema = new mongoose.Schema(
  {
    itemId: { type: String, required: true },
    classification: {
      type: String,
      enum: [
        'matched',
        'missing_in_ledger',
        'missing_at_provider',
        'amount_mismatch',
        'delayed_confirmation',
        'failed_or_reversed',
        'duplicate_notification',
      ],
      required: true,
    },
    providerCode: { type: String, required: true },
    providerReference: { type: String, default: null },
    paymentAttemptId: { type: String, default: null },
    transactionId: { type: String, default: null },
    expectedAmountMinor: { type: Number, default: null },
    providerAmountMinor: { type: Number, default: null },
    currency: { type: String, default: 'ETB' },
    notes: { type: String, default: '' },
    resolutionStatus: {
      type: String,
      enum: ['open', 'resolved', 'ignored'],
      default: 'open',
    },
    resolutionNote: { type: String, default: null },
    resolvedByUserId: { type: String, default: null },
    resolvedAt: { type: Date, default: null },
  },
  { _id: false }
);

const reconciliationRunSchema = new mongoose.Schema(
  {
    mode: {
      type: String,
      enum: ['provider_check', 'statement_import'],
      required: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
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
    createdByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    providerCode: {
      type: String,
      default: null,
    },
    summary: {
      totalChecked: { type: Number, default: 0 },
      matched: { type: Number, default: 0 },
      missingInLedger: { type: Number, default: 0 },
      missingAtProvider: { type: Number, default: 0 },
      amountMismatches: { type: Number, default: 0 },
      delayedConfirmations: { type: Number, default: 0 },
      failedOrReversed: { type: Number, default: 0 },
      duplicateNotifications: { type: Number, default: 0 },
      needsInvestigation: { type: Number, default: 0 },
    },
    items: {
      type: [reconciliationItemSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

reconciliationRunSchema.index({ accountId: 1, createdAt: -1 });
reconciliationRunSchema.index({ workspaceId: 1, createdAt: -1 });

export const serializeReconciliationRun = (run) => {
  if (!run) {
    return null;
  }

  return {
    id: String(run._id ?? run.id),
    mode: run.mode,
    accountId: String(run.accountId),
    ownerType: run.ownerType,
    ownerUserId: run.ownerUserId ? String(run.ownerUserId) : null,
    workspaceId: run.workspaceId ? String(run.workspaceId) : null,
    createdByUserId: String(run.createdByUserId),
    providerCode: run.providerCode ?? null,
    summary: run.summary,
    items: run.items ?? [],
    createdAt: run.createdAt ?? null,
    updatedAt: run.updatedAt ?? null,
  };
};

const ReconciliationRun =
  mongoose.models.ReconciliationRun ||
  mongoose.model('ReconciliationRun', reconciliationRunSchema);

export default ReconciliationRun;
