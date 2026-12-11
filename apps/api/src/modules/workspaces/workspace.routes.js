import { Router } from 'express';
import validate from '../../middleware/validate.js';
import { PERMISSIONS } from '../memberships/permissions.js';
import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
} from './workspace.validation.js';

export const createWorkspaceRoutes = ({
  workspaceController,
  authenticate,
  requireWorkspacePermission,
  membershipRoutes,
  workspaceAccountRoutes,
}) => {
  const router = Router();

  router.use(authenticate);

  router.get('/', workspaceController.listMine);
  router.post('/', validate(createWorkspaceSchema), workspaceController.create);

  router.get(
    '/:workspaceId',
    requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
    workspaceController.getOne
  );
  router.patch(
    '/:workspaceId',
    requireWorkspacePermission(PERMISSIONS.WORKSPACE_MANAGE),
    validate(updateWorkspaceSchema),
    workspaceController.update
  );

  router.use('/:workspaceId/members', membershipRoutes);
  router.use('/:workspaceId/accounts', workspaceAccountRoutes);

  return router;
};

export default createWorkspaceRoutes;
