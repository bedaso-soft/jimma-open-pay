import { Router } from 'express';
import validate from '../../middleware/validate.js';
import {
  createPaymentRequestSchema,
  listPaymentRequestsSchema,
  updatePaymentRequestSchema,
} from './payment-request.validation.js';

export const createPaymentRequestRoutes = ({
  paymentRequestController,
  authenticate,
}) => {
  const router = Router();

  router.use(authenticate);

  router.get(
    '/',
    validate(listPaymentRequestsSchema),
    paymentRequestController.list
  );
  router.post(
    '/',
    validate(createPaymentRequestSchema),
    paymentRequestController.create
  );
  router.get('/:requestId', paymentRequestController.getById);
  router.patch(
    '/:requestId',
    validate(updatePaymentRequestSchema),
    paymentRequestController.updateById
  );
  router.get(
    '/:requestId/attempts',
    paymentRequestController.listAttempts
  );

  return router;
};

export default createPaymentRequestRoutes;
