import { z } from 'zod';

const modeEnum = z.enum(['static', 'dynamic']);
const purposeEnum = z.enum([
  'checkout',
  'care_fund',
  'iqub_pot',
  'personal_request',
]);

export const listPaymentRequestsSchema = {
  query: z.object({
    accountId: z.string().trim().min(1).optional(),
    workspaceId: z.string().trim().min(1).optional(),
    mode: modeEnum.optional(),
    purpose: purposeEnum.optional(),
    status: z.enum(['active', 'completed', 'cancelled', 'expired']).optional(),
  }),
};

export const createPaymentRequestSchema = {
  body: z
    .object({
      accountId: z.string().trim().min(1, 'accountId is required'),
      mode: modeEnum,
      purpose: purposeEnum.default('checkout'),
      title: z
        .string()
        .trim()
        .min(2, 'Title must be at least 2 characters')
        .max(120, 'Title must be at most 120 characters'),
      description: z.string().trim().max(500).optional(),
      currency: z.enum(['ETB']).default('ETB'),
      amountMinor: z.number().int().positive().nullable().optional(),
      targetAmountMinor: z.number().int().positive().nullable().optional(),
      allowMultiplePayments: z.boolean().optional(),
      allowedConnectionIds: z.array(z.string().trim().min(1)).max(20).optional(),
      expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
    })
    .superRefine((data, ctx) => {
      if (data.mode === 'static') {
        if (data.amountMinor !== undefined && data.amountMinor !== null) {
          ctx.addIssue({
            code: 'custom',
            path: ['amountMinor'],
            message: 'Static QR requests must not fix amountMinor; payer enters the amount',
          });
        }
      }

      if (data.mode === 'dynamic' && data.purpose === 'checkout') {
        if (data.amountMinor === undefined || data.amountMinor === null) {
          ctx.addIssue({
            code: 'custom',
            path: ['amountMinor'],
            message: 'Dynamic checkout requests require a positive integer amountMinor',
          });
        }
      }
    }),
};

export const updatePaymentRequestSchema = {
  body: z
    .object({
      title: z
        .string()
        .trim()
        .min(2, 'Title must be at least 2 characters')
        .max(120, 'Title must be at most 120 characters')
        .optional(),
      description: z.string().trim().max(500).optional(),
      status: z.enum(['active', 'cancelled']).optional(),
      expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};
