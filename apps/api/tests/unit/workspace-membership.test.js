import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ApiError from '../../src/utils/ApiError.js';
import { createAccountService } from '../../src/modules/accounts/account.service.js';
import { createWorkspaceService } from '../../src/modules/workspaces/workspace.service.js';
import { createMembershipService } from '../../src/modules/memberships/membership.service.js';
import { createInMemoryRepositories } from '../helpers/in-memory-repositories.js';

const setupDomain = async () => {
  const repos = createInMemoryRepositories();
  const accountService = createAccountService({
    accountRepository: repos.accountRepository,
    membershipRepository: repos.membershipRepository,
  });
  const workspaceService = createWorkspaceService({
    workspaceRepository: repos.workspaceRepository,
    membershipRepository: repos.membershipRepository,
    accountService,
  });
  const membershipService = createMembershipService({
    membershipRepository: repos.membershipRepository,
    userRepository: repos.userRepository,
  });

  const owner = await repos.userRepository.create({
    fullName: 'Owner User',
    email: 'owner@example.com',
    passwordHash: 'hash',
  });
  const staff = await repos.userRepository.create({
    fullName: 'Staff User',
    email: 'staff@example.com',
    passwordHash: 'hash',
  });

  return { repos, accountService, workspaceService, membershipService, owner, staff };
};

describe('workspace, membership, and account services', () => {
  it('creates workspace with owner membership and default business account', async () => {
    const { workspaceService, owner } = await setupDomain();

    const created = await workspaceService.createWorkspace({
      userId: owner._id,
      name: 'Jimma Roasters',
      category: 'merchant',
    });

    assert.equal(created.workspace.name, 'Jimma Roasters');
    assert.equal(created.workspace.defaultCurrency, 'ETB');
    assert.equal(created.membership.role, 'owner');
    assert.equal(created.defaultAccount.type, 'business');
    assert.equal(created.defaultAccount.workspaceId, created.workspace.id);
  });

  it('prevents non-owner escalation and protects the last active owner', async () => {
    const { workspaceService, membershipService, owner, staff } =
      await setupDomain();

    const created = await workspaceService.createWorkspace({
      userId: owner._id,
      name: 'Iqub Group',
      category: 'iqub',
    });

    const staffMember = await membershipService.addMember({
      workspaceId: created.workspace.id,
      actorMembership: created.membership,
      email: 'staff@example.com',
      role: 'admin',
    });

    assert.equal(staffMember.role, 'admin');

    // Admin cannot add or promote someone to owner
    await assert.rejects(
      () =>
        membershipService.updateMemberRole({
          workspaceId: created.workspace.id,
          membershipId: staffMember.id,
          actorMembership: staffMember,
          role: 'owner',
        }),
      (err) => err instanceof ApiError && err.statusCode === 403
    );

    // Owner cannot demote or remove themselves when they are the last owner
    await assert.rejects(
      () =>
        membershipService.updateMemberRole({
          workspaceId: created.workspace.id,
          membershipId: created.membership.id,
          actorMembership: created.membership,
          role: 'admin',
        }),
      (err) => err instanceof ApiError && err.statusCode === 409
    );

    await assert.rejects(
      () =>
        membershipService.removeMember({
          workspaceId: created.workspace.id,
          membershipId: created.membership.id,
          actorMembership: created.membership,
        }),
      (err) => err instanceof ApiError && err.statusCode === 409
    );

    // Non-owner admin can leave the workspace cleanly
    const removed = await membershipService.removeMember({
      workspaceId: created.workspace.id,
      membershipId: staffMember.id,
      actorMembership: staffMember,
    });
    assert.equal(removed.removed, true);
    assert.ok(staff._id);
  });
});
