import { Router } from 'express';
import validate from '../../middleware/validate.js';
import { updateProfileSchema } from './user.validation.js';

export const createUserRoutes = ({ userController, authenticate }) => {
  const router = Router();

  router.use(authenticate);
  router.get('/me', userController.getMe);
  router.patch('/me', validate(updateProfileSchema), userController.updateMe);

  return router;
};

export default createUserRoutes;
