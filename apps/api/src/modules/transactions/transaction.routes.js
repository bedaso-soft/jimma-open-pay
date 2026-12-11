import { Router } from 'express';
import validate from '../../middleware/validate.js';
import {
  listTransactionsSchema,
  refundTransactionSchema,
} from './transaction.validation.js';

export const createTransactionRoutes = ({
  transactionController,
  authenticate,
}) => {
  const router = Router();

  router.use(authenticate);
  router.get(
    '/',
    validate(listTransactionsSchema),
    transactionController.list
  );
  router.get('/:transactionId', transactionController.getById);
  router.post(
    '/:transactionId/refund',
    validate(refundTransactionSchema),
    transactionController.refund
  );

  return router;
};

export default createTransactionRoutes;
