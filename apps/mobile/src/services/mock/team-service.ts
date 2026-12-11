import { ALL_ROLES, assignableRoles, canModifyMember } from '@/lib/permissions';
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { normalizeEthiopianPhone } from '@/lib/phone';
import type { TeamService } from '@/services/types';
import type { TeamMember, WorkspaceRole } from '@/types/domain';

import { delay } from './helpers';
import { store } from './store';
import { activeUser, activeWorkspace } from './workspaces';

const MAX_TEAM_MEMBERS = 50;

// Every rule is repeated here on each call: the real server must never trust
// the app to have hidden a button.
function actorRole(): WorkspaceRole {
  return activeWorkspace().role;
}

function assertCanManageTeam(): void {
  if (assignableRoles(actorRole()).length === 0) {
    throw new Error('forbidden');
  }
}

function assertGrantable(role: WorkspaceRole): void {
  if (!ALL_ROLES.includes(role) || role === 'owner') {
    throw new Error('invalid_role');
  }
  if (!assignableRoles(actorRole()).includes(role)) {
    throw new Error('forbidden');
  }
}

/** The "you" row always shows your real role in this workspace. */
function withLiveRole(member: TeamMember): TeamMember {
  if (!member.isYou) {
    return member;
  }
  const you = activeUser();
  return { ...member, name: you.fullName, phone: you.phone, role: actorRole() };
}

function findMember(memberId: string): TeamMember {
  const member = store.team.find((m) => m.id === memberId);
  if (!member) {
    throw new Error('not_found');
  }
  return withLiveRole(member);
}

function assertCanModify(member: TeamMember): void {
  if (member.isYou) {
    throw new Error('self');
  }
  if (!canModifyMember(actorRole(), member.role)) {
    throw new Error('forbidden');
  }
}

export const mockTeamService: TeamService = {
  async list() {
    await delay(300);
    const role = actorRole();
    return {
      members: store.team.map(withLiveRole),
      myRole: role,
      canManage: assignableRoles(role).length > 0,
      assignableRoles: assignableRoles(role),
    };
  },

  async invite(input) {
    await delay(400);
    assertCanManageTeam();
    assertGrantable(input.role);

    const name = input.name.trim();
    if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
      throw new Error('invalid_name');
    }
    const phone = normalizeEthiopianPhone(input.phone);
    if (phone === null) {
      throw new Error('invalid_phone');
    }
    if (store.team.some((m) => m.phone === phone)) {
      throw new Error('duplicate_member');
    }
    if (store.team.length >= MAX_TEAM_MEMBERS) {
      throw new Error('too_many_members');
    }

    store.counters.member += 1;
    const member: TeamMember = {
      id: `member-${store.counters.member}`,
      name,
      phone,
      role: input.role,
      status: 'invited',
      isYou: false,
    };
    store.team = [...store.team, member];
    return member;
  },

  async changeRole(memberId, role) {
    await delay(300);
    assertCanManageTeam();
    const member = findMember(memberId);
    assertCanModify(member);
    assertGrantable(role);
    store.team = store.team.map((m) => (m.id === memberId ? { ...m, role } : m));
  },

  async remove(memberId) {
    await delay(300);
    assertCanManageTeam();
    const member = findMember(memberId);
    assertCanModify(member);
    store.team = store.team.filter((m) => m.id !== memberId);
  },
};
