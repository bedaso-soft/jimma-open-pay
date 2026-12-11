import { z } from 'zod';

const normalizePhoneInput = (value) => {
  if (value === null || value === undefined) {
    return value;
  }

  const compact = String(value).replace(/[\s()-]+/g, '').trim();
  if (!compact) {
    return '';
  }

  // Convert local Ethiopian mobile format (09xxxxxxxx / 07xxxxxxxx) to E.164 (+251...)
  if (/^0[79]\d{8}$/.test(compact)) {
    return `+251${compact.slice(1)}`;
  }

  return compact;
};

export const phoneSchema = z
  .string()
  .transform(normalizePhoneInput)
  .refine((val) => /^\+?[1-9]\d{7,14}$/.test(val), {
    message:
      'Phone number must be valid (e.g. +251911223344 or 0911223344)',
  });

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one number');

export const registerSchema = {
  body: z.object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(120, 'Full name must be at most 120 characters'),
    email: z.string().trim().email('Valid email address is required').max(254),
    phone: phoneSchema.optional(),
    password: passwordSchema,
  }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email('Valid email address is required').max(254),
    password: z.string().min(1, 'Password is required').max(128),
  }),
};

export const refreshSchema = {
  body: z.object({
    refreshToken: z.string().trim().min(1, 'Refresh token is required'),
  }),
};

export const logoutSchema = {
  body: z.object({
    refreshToken: z.string().trim().min(1, 'Refresh token is required'),
  }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordSchema,
  }),
};
