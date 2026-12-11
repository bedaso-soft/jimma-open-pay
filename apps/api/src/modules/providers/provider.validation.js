import { z } from 'zod';

export const listConnectionsSchema = {
  query: z.object({
    accountId: z.string().trim().min(1).optional(),
    workspaceId: z.string().trim().min(1).optional(),
  }),
};

export const createConnectionSchema = {
  body: z.object({
    accountId: z.string().trim().min(1, 'accountId is required'),
    providerCode: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]+$/, 'providerCode must be lowercase alphanumeric/underscore'),
    label: z
      .string()
      .trim()
      .min(2, 'Connection label must be at least 2 characters')
      .max(120, 'Connection label must be at most 120 characters'),
    config: z.record(z.string(), z.unknown()).default({}),
    credentials: z.record(z.string(), z.unknown()).default({}),
  }),
};

export const updateConnectionSchema = {
  body: z
    .object({
      label: z
        .string()
        .trim()
        .min(2, 'Connection label must be at least 2 characters')
        .max(120, 'Connection label must be at most 120 characters')
        .optional(),
      status: z.enum(['active', 'disabled']).optional(),
      config: z.record(z.string(), z.unknown()).optional(),
      credentials: z.record(z.string(), z.unknown()).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const simulateMockLifecycleSchema = {
  body: z.object({
    action: z.enum(['initiate', 'lookup', 'verify', 'balance', 'refund']),
    amountMinor: z.number().int().positive().optional(),
    currency: z.string().trim().optional(),
    reference: z.string().trim().max(120).optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
    requestedOutcome: z.enum(['pending', 'succeeded', 'failed']).optional(),
    providerReference: z.string().trim().min(4).max(160).optional(),
    forceOutcome: z.enum(['succeeded', 'failed']).optional(),
    expectedAmountMinor: z.number().int().positive().optional(),
    expectedCurrency: z.string().trim().optional(),
  }),
};

export const discoverOpenPaymentsWalletSchema = {
  body: z.object({
    walletAddress: z.string().trim().min(1, 'walletAddress is required'),
  }),
};
