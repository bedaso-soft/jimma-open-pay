import { z } from 'zod';

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const categoryEnum = z.enum([
  'merchant',
  'organization',
  'care_fund',
  'iqub',
  'other',
]);

export const createWorkspaceSchema = {
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Workspace name must be at least 2 characters')
      .max(120, 'Workspace name must be at most 120 characters'),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, 'Slug must be at least 2 characters')
      .max(80, 'Slug must be at most 80 characters')
      .regex(
        slugPattern,
        'Slug may contain only lowercase letters, numbers, and hyphens'
      )
      .optional(),
    category: categoryEnum.default('merchant'),
    description: z.string().trim().max(500).optional(),
    defaultCurrency: z.enum(['ETB']).default('ETB'),
  }),
};

export const updateWorkspaceSchema = {
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Workspace name must be at least 2 characters')
        .max(120, 'Workspace name must be at most 120 characters')
        .optional(),
      slug: z
        .string()
        .trim()
        .toLowerCase()
        .min(2, 'Slug must be at least 2 characters')
        .max(80, 'Slug must be at most 80 characters')
        .regex(
          slugPattern,
          'Slug may contain only lowercase letters, numbers, and hyphens'
        )
        .optional(),
      category: categoryEnum.optional(),
      description: z.string().trim().max(500).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};
