import { z } from 'zod';
import { phoneSchema } from '../auth/auth.validation.js';

export const updateProfileSchema = {
  body: z
    .object({
      fullName: z
        .string()
        .trim()
        .min(2, 'Full name must be at least 2 characters')
        .max(120, 'Full name must be at most 120 characters')
        .optional(),
      phone: phoneSchema.nullable().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};
