import { z } from 'zod';
import { createLocalSandboxAdapter } from './local-sandbox.factory.js';

const configSchema = z
  .object({
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{10,20}$/, 'CBE accountNumber must be 10-20 digits'),
    accountHolderName: z
      .string()
      .trim()
      .min(2, 'accountHolderName must be at least 2 characters')
      .max(120),
    branchName: z.string().trim().max(120).optional(),
    defaultOutcome: z.enum(['pending', 'succeeded', 'failed']).default('pending'),
    simulatedBalanceMinor: z.number().int().min(0).max(1_000_000_000).default(500_000),
  })
  .strict();

const credentialsSchema = z
  .object({
    merchantApiKey: z.string().trim().min(4).max(256).optional(),
    webhookSecret: z.string().trim().min(8).max(256).optional(),
  })
  .strict()
  .optional();

export const createCbeAdapter = () =>
  createLocalSandboxAdapter({
    code: 'cbe',
    displayName: 'Commercial Bank of Ethiopia (CBE Sandbox)',
    kind: 'bank',
    refPrefix: 'cbe_ref',
    signatureHeader: 'x-cbe-signature',
    configSchema,
    credentialsSchema,
    buildInstructions: ({ connection, providerReference, majorAmount, currency }) =>
      `[Simulated CBE Sandbox] Transfer ${majorAmount} ${currency} to CBE account ${connection.config?.accountNumber} (${connection.config?.accountHolderName}) with narrative reference ${providerReference}.`,
  });
