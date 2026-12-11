import { z } from 'zod';

export const createWorkspaceAccountSchema = {
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Account name must be at least 2 characters')
      .max(120, 'Account name must be at most 120 characters'),
    defaultCurrency: z.enum(['ETB']).default('ETB'),
    description: z.string().trim().max(300).optional(),
  }),
};

export const updateAccountSchema = {
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Account name must be at least 2 characters')
        .max(120, 'Account name must be at most 120 characters')
        .optional(),
      description: z.string().trim().max(300).optional(),
      status: z.enum(['active', 'archived']).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};
