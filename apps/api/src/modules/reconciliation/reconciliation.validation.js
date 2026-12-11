import { z } from 'zod';

const providerRecordSchema = z.object({
  providerReference: z.string().trim().min(1),
  amountMinor: z.number().int().nonnegative(),
  currency: z.enum(['ETB']).default('ETB'),
  status: z.enum(['succeeded', 'pending', 'failed', 'reversed', 'refunded']),
});

export const createReconciliationRunSchema = {
  body: z
    .object({
      accountId: z.string().trim().min(1, 'accountId is required'),
      mode: z.enum(['provider_check', 'statement_import']),
      providerCode: z.string().trim().toLowerCase().optional(),
      providerRecords: z.array(providerRecordSchema).max(500).optional(),
      csvText: z.string().trim().min(1).max(200_000).optional(),
    })
    .superRefine((data, ctx) => {
      if (data.mode === 'statement_import') {
        if (!data.providerCode) {
          ctx.addIssue({
            code: 'custom',
            path: ['providerCode'],
            message: 'providerCode is required for statement_import reconciliation',
          });
        }
        const hasRecordsArray = Array.isArray(data.providerRecords);
        const hasCsvText = typeof data.csvText === 'string' && data.csvText.length > 0;
        if (!hasRecordsArray && !hasCsvText) {
          ctx.addIssue({
            code: 'custom',
            path: ['providerRecords'],
            message:
              'Provide either providerRecords array or csvText for statement_import reconciliation',
          });
        }
      }
    }),
};

export const listReconciliationRunsSchema = {
  query: z.object({
    accountId: z.string().trim().min(1).optional(),
    workspaceId: z.string().trim().min(1).optional(),
  }),
};

export const resolveReconciliationItemSchema = {
  body: z.object({
    resolutionStatus: z.enum(['resolved', 'ignored']),
    resolutionNote: z
      .string()
      .trim()
      .min(3, 'resolutionNote must be at least 3 characters')
      .max(500),
  }),
};
