import { Router } from 'express';
import validate from '../../middleware/validate.js';
import {
  createReconciliationRunSchema,
  listReconciliationRunsSchema,
  resolveReconciliationItemSchema,
} from './reconciliation.validation.js';

export const createReconciliationRoutes = ({
  reconciliationController,
  authenticate,
}) => {
  const router = Router();

  router.use(authenticate);

  router.get(
    '/runs',
    validate(listReconciliationRunsSchema),
    reconciliationController.listRuns
  );
  router.post(
    '/runs',
    validate(createReconciliationRunSchema),
    reconciliationController.createRun
  );
  router.get('/runs/:runId', reconciliationController.getRun);
  router.patch(
    '/runs/:runId/items/:itemId',
    validate(resolveReconciliationItemSchema),
    reconciliationController.resolveItem
  );

  return router;
};

export default createReconciliationRoutes;
