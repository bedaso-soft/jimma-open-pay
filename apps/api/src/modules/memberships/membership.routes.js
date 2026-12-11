import { Router } from 'express';
import validate from '../../middleware/validate.js';
import { PERMISSIONS } from './permissions.js';
import {
  addMemberSchema,
  updateMemberRoleSchema,
} from './membership.validation.js';

export const createMembershipRoutes = ({
  membershipController,
  requireWorkspacePermission,
}) => {
  const router = Router({ mergeParams: true });

  router.get(
    '/',
    requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
    membershipController.list
  );
  router.post(
    '/',
    requireWorkspacePermission(PERMISSIONS.MEMBERS_MANAGE),
    validate(addMemberSchema),
    membershipController.add
  );
  router.patch(
    '/:membershipId',
    requireWorkspacePermission(PERMISSIONS.MEMBERS_MANAGE),
    validate(updateMemberRoleSchema),
    membershipController.updateRole
  );
  router.delete(
    '/:membershipId',
    requireWorkspacePermission(PERMISSIONS.WORKSPACE_READ),
    membershipController.remove
  );

  return router;
};

export default createMembershipRoutes;
