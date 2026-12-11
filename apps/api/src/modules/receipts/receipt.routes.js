import { Router } from 'express';
import { z } from 'zod';
import validate from '../../middleware/validate.js';

const listReceiptsSchema = {
  query: z.object({
    accountId: z.string().trim().min(1).optional(),
    workspaceId: z.string().trim().min(1).optional(),
  }),
};

export const createReceiptRoutes = ({ receiptController, authenticate }) => {
  const router = Router();

  router.use(authenticate);
  router.get('/', validate(listReceiptsSchema), receiptController.list);
  router.get('/:receiptId', receiptController.getById);

  return router;
};

export default createReceiptRoutes;
