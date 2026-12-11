import { Router } from 'express';
import validate from '../../middleware/validate.js';
import { PERMISSIONS } from '../memberships/permissions.js';
import {
  createWorkspaceAccountSchema,
  updateAccountSchema,
} from './account.validation.js';

export const createAccountRoutes = ({ accountController, authenticate }) => {
  const router = Router();

  router.use(authenticate);
  router.get('/', accountController.listMine);
  router.get('/:accountId', accountController.getById);
  router.patch(
    '/:accountId',
    validate(updateAccountSchema),
    accountController.updateById
  );

  return router;
};

export const createWorkspaceAccountRoutes = ({
  accountController,
  requireWorkspacePermission,
}) => {
  const router = Router({ mergeParams: true });

  router.get(
    '/',
    requireWorkspacePermission(PERMISSIONS.ACCOUNTS_READ),
    accountController.listByWorkspace
  );
  router.post(
    '/',
    requireWorkspacePermission(PERMISSIONS.ACCOUNTS_MANAGE),
    validate(createWorkspaceAccountSchema),
    accountController.createInWorkspace
  );

  return router;
};

export default createAccountRoutes;
