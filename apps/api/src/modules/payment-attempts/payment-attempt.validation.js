import { z } from 'zod';

export const initiateCheckoutAttemptSchema = {
  body: z
    .object({
      connectionId: z.string().trim().min(1).optional(),
      destinationConnectionId: z.string().trim().min(1).optional(),
      senderProviderCode: z.string().trim().toLowerCase().min(1).optional(),
      senderWalletAddress: z.string().trim().min(1).max(300).optional(),
      routeKey: z.string().trim().min(1).max(200).optional(),
      amountMinor: z.number().int().positive().optional(),
      payerLabel: z.string().trim().min(1).max(120).optional(),
      idempotencyKey: z.string().trim().min(4).max(128).optional(),
      requestedOutcome: z.enum(['pending', 'succeeded', 'failed']).optional(),
    })
    .refine(
      (data) =>
        Boolean(
          data.routeKey ||
            data.senderProviderCode ||
            data.destinationConnectionId ||
            data.connectionId
        ),
      {
        message:
          'Provide senderProviderCode, routeKey, or destinationConnectionId',
      }
    ),
};

export const verifyCheckoutAttemptSchema = {
  body: z
    .object({
      mockOutcome: z.enum(['succeeded', 'failed']).optional(),
    })
    .default({}),
};
