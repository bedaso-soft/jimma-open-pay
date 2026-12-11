import { Router } from 'express';
import validate from '../../middleware/validate.js';
import {
  initiateCheckoutAttemptSchema,
  verifyCheckoutAttemptSchema,
} from './payment-attempt.validation.js';

export const createCheckoutRoutes = ({
  checkoutController,
  optionalAuthenticate,
}) => {
  const router = Router();

  router.get('/:publicCode', checkoutController.getCheckout);
  router.post(
    '/:publicCode/attempts',
    validate(initiateCheckoutAttemptSchema),
    checkoutController.initiateAttempt
  );
  router.get(
    '/:publicCode/attempts/:attemptId',
    optionalAuthenticate,
    checkoutController.getAttempt
  );
  router.post(
    '/:publicCode/attempts/:attemptId/verify',
    optionalAuthenticate,
    validate(verifyCheckoutAttemptSchema),
    checkoutController.verifyAttempt
  );
  router.get(
    '/:publicCode/attempts/:attemptId/receipt',
    optionalAuthenticate,
    checkoutController.getAttemptReceipt
  );

  return router;
};

export default createCheckoutRoutes;
