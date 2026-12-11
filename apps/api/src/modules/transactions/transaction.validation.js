import { z } from 'zod';

export const listTransactionsSchema = {
  query: z.object({
    accountId: z.string().trim().min(1).optional(),
    workspaceId: z.string().trim().min(1).optional(),
    providerCode: z.string().trim().toLowerCase().optional(),
    status: z.enum(['verified', 'reversed', 'refunded']).optional(),
    isSimulated: z.enum(['true', 'false']).optional(),
  }),
};

export const refundTransactionSchema = {
  body: z.object({
    amountMinor: z.number().int().positive().optional(),
    reason: z
      .string()
      .trim()
      .min(3, 'Refund reason must be at least 3 characters')
      .max(300)
      .optional(),
  }),
};
