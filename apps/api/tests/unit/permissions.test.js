import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../../src/utils/ApiError.js';
import {
  PERMISSIONS,
  createRequireWorkspacePermission,
  getPermissionsForRole,
  hasPermission,
} from '../../src/modules/memberships/permissions.js';
import { serializeWorkspace } from '../../src/modules/workspaces/workspace.model.js';
import { serializeMembership } from '../../src/modules/memberships/membership.model.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

describe('workspace RBAC permissions', () => {
  it('assigns expected permissions per role', () => {
    assert.equal(hasPermission('owner', PERMISSIONS.MEMBERS_MANAGE), true);
    assert.equal(hasPermission('admin', PERMISSIONS.ACCOUNTS_MANAGE), true);
    assert.equal(hasPermission('cashier', PERMISSIONS.PAYMENTS_COLLECT), true);
    assert.equal(hasPermission('cashier', PERMISSIONS.MEMBERS_MANAGE), false);
    assert.equal(hasPermission('viewer', PERMISSIONS.PAYMENTS_COLLECT), false);
    assert.deepEqual(getPermissionsForRole('unknown'), []);
  });

  it('enforces workspace membership, status, and role permissions in middleware', async () => {
    const repos = createInMemoryRepositories();
    const workspace = await repos.workspaceRepository.create({
      name: 'Jimma Coffee',
      slug: 'jimma-coffee',
      createdByUserId: '507f1f77bcf86cd799439011',
    });
    const workspaceId = String(workspace._id);

    await repos.membershipRepository.create({
      workspaceId,
      userId: '507f1f77bcf86cd799439012',
      role: 'cashier',
      status: 'active',
    });

    const requirePermission = createRequireWorkspacePermission({
      workspaceRepository: repos.workspaceRepository,
      membershipRepository: repos.membershipRepository,
      serializeWorkspace,
      serializeMembership,
    });

    const runMiddleware = async (permission, userId, targetWorkspaceId = workspaceId) => {
      const req = {
        params: { workspaceId: targetWorkspaceId },
        user: { id: userId },
      };
      let nextArg;
      await requirePermission(permission)(req, {}, (err) => {
        nextArg = err;
      });
      return { req, nextArg };
    };

    const invalidIdResult = await runMiddleware(
      PERMISSIONS.WORKSPACE_READ,
      '507f1f77bcf86cd799439012',
      'bad-id'
    );
    assert.ok(invalidIdResult.nextArg instanceof ApiError);
    assert.equal(invalidIdResult.nextArg.statusCode, 400);

    const nonMemberResult = await runMiddleware(
      PERMISSIONS.WORKSPACE_READ,
      '507f1f77bcf86cd799439099'
    );
    assert.equal(nonMemberResult.nextArg.statusCode, 403);

    const forbiddenRoleResult = await runMiddleware(
      PERMISSIONS.MEMBERS_MANAGE,
      '507f1f77bcf86cd799439012'
    );
    assert.equal(forbiddenRoleResult.nextArg.statusCode, 403);

    const allowedResult = await runMiddleware(
      PERMISSIONS.PAYMENTS_COLLECT,
      '507f1f77bcf86cd799439012'
    );
    assert.equal(allowedResult.nextArg, undefined);
    assert.equal(allowedResult.req.workspace.id, workspaceId);
    assert.equal(allowedResult.req.membership.role, 'cashier');
  });
});
