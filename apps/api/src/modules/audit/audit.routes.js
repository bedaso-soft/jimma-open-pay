import { Router } from 'express';
import { z } from 'zod';
import validate from '../../middleware/validate.js';

const listAuditLogsSchema = {
  query: z.object({
    workspaceId: z.string().trim().min(1).optional(),
    accountId: z.string().trim().min(1).optional(),
    action: z.string().trim().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  }),
};

export const createAuditRoutes = ({ auditController, authenticate }) => {
  const router = Router();

  router.use(authenticate);
  router.get('/', validate(listAuditLogsSchema), auditController.list);

  return router;
};

export default createAuditRoutes;
