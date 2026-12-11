import { Router } from 'express';
import validate from '../../middleware/validate.js';
import {
  changePasswordSchema,
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
} from './auth.validation.js';

export const createAuthRoutes = ({
  authController,
  authenticate,
  authRateLimiter,
}) => {
  const router = Router();

  router.post(
    '/register',
    authRateLimiter,
    validate(registerSchema),
    authController.register
  );
  router.post(
    '/login',
    authRateLimiter,
    validate(loginSchema),
    authController.login
  );
  router.post(
    '/refresh',
    authRateLimiter,
    validate(refreshSchema),
    authController.refresh
  );

  router.post('/logout', validate(logoutSchema), authController.logout);
  router.post('/logout-all', authenticate, authController.logoutAll);
  router.post(
    '/change-password',
    authenticate,
    validate(changePasswordSchema),
    authController.changePassword
  );
  router.get('/me', authenticate, authController.me);

  return router;
};

export default createAuthRoutes;
