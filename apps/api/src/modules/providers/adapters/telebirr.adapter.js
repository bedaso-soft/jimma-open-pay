import { z } from 'zod';
import { createLocalSandboxAdapter } from './local-sandbox.factory.js';

const configSchema = z
  .object({
    merchantShortCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{4,16}$/, 'merchantShortCode must be 4-16 alphanumeric characters'),
    merchantName: z
      .string()
      .trim()
      .min(2, 'merchantName must be at least 2 characters')
      .max(120),
    receivePhoneNumber: z
      .string()
      .trim()
      .regex(/^(?:\+251|251|0)?9\d{8}$/, 'receivePhoneNumber must be a valid Ethiopian mobile number')
      .optional(),
    defaultOutcome: z.enum(['pending', 'succeeded', 'failed']).default('pending'),
    simulatedBalanceMinor: z.number().int().min(0).max(1_000_000_000).default(500_000),
  })
  .strict();

const credentialsSchema = z
  .object({
    appSecret: z.string().trim().min(4).max(256).optional(),
    webhookSecret: z.string().trim().min(8).max(256).optional(),
  })
  .strict()
  .optional();

export const createTelebirrAdapter = () =>
  createLocalSandboxAdapter({
    code: 'telebirr',
    displayName: 'Telebirr Mobile Money (Sandbox)',
    kind: 'mobile_money',
    refPrefix: 'tbr_ref',
    signatureHeader: 'x-telebirr-signature',
    configSchema,
    credentialsSchema,
    buildInstructions: ({ connection, providerReference, majorAmount, currency }) =>
      `[Simulated Telebirr Sandbox] Pay ${majorAmount} ${currency} to Telebirr Short Code ${connection.config?.merchantShortCode} (${connection.config?.merchantName}) using reference ${providerReference}.`,
  });
