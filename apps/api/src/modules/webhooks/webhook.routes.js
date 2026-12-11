import { Router } from 'express';
import { z } from 'zod';
import validate from '../../middleware/validate.js';

const listWebhookEventsSchema = {
  query: z.object({
    accountId: z.string().trim().min(1).optional(),
    workspaceId: z.string().trim().min(1).optional(),
  }),
};

export const createWebhookRoutes = ({ webhookController, authenticate }) => {
  const router = Router();

  router.get(
    '/events',
    authenticate,
    validate(listWebhookEventsSchema),
    webhookController.listEvents
  );

  // Public provider callback endpoint; authenticated per provider adapter signature/payload rules.
  router.post('/:providerCode', webhookController.ingest);

  return router;
};

export default createWebhookRoutes;
