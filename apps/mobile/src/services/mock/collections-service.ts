import {
  buildCycleSummary,
  careFundSummary,
  currentCycleNumber,
  cycleDate,
  memberCycleStatus,
} from '@/lib/collections';
import {
  IQUB_START_OFFSET_DAYS,
  MAX_COLLECTION_DESCRIPTION_LENGTH,
  MAX_IQUB_MEMBERS,
  MAX_NAME_LENGTH,
  MAX_REQUEST_MINOR,
  MIN_NAME_LENGTH,
} from '@/lib/limits';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { addDays } from '@/lib/collections';
import { startOfDay } from '@/lib/time';
import type { CollectionsService } from '@/services/types';
import type {
  Collection,
  CollectionListItem,
  Contribution,
  Contributor,
  CycleSummary,
  IqubFrequency,
  WorkspaceRole,
} from '@/types/domain';

import { mockWorkspace } from './data';
import { delay, randomToken } from './helpers';
import { store, type RawContribution } from './store';

const MANAGE_ROLES: WorkspaceRole[] = ['owner', 'admin', 'collector'];
const VIEW_ROLES: WorkspaceRole[] = [...MANAGE_ROLES, 'viewer'];
const FREQUENCIES: IqubFrequency[] = ['weekly', 'biweekly', 'monthly'];

// The mock repeats every permission and validation check on each call, because
// the real server must never trust the app to have hidden a button or checked a form.
export function assertCanView(): void {
  if (!VIEW_ROLES.includes(mockWorkspace.role)) {
    throw new Error('forbidden');
  }
}

export function assertCanManage(): void {
  if (!MANAGE_ROLES.includes(mockWorkspace.role)) {
    throw new Error('forbidden');
  }
}

export function canManage(): boolean {
  return MANAGE_ROLES.includes(mockWorkspace.role);
}

function checkName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH) {
    throw new Error('invalid_name');
  }
  return trimmed;
}

function checkDescription(description: string): string {
  const trimmed = description.trim();
  if (trimmed.length > MAX_COLLECTION_DESCRIPTION_LENGTH) {
    throw new Error('invalid_text');
  }
  return trimmed;
}

function checkAmount(amountMinor: number): void {
  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor <= 0 ||
    amountMinor > MAX_REQUEST_MINOR
  ) {
    throw new Error('invalid_amount');
  }
}

export function findCollection(id: string): Collection {
  const collection = store.collections.find((c) => c.id === id);
  if (!collection) {
    throw new Error('not_found');
  }
  return collection;
}

export function membersOf(collectionId: string): Contributor[] {
  return store.members[collectionId] ?? [];
}

/** Contributions without the server-only fields. */
export function contributionsOf(collectionId: string): Contribution[] {
  return store.contributions
    .filter((c) => c.collectionId === collectionId)
    .map(toPublic);
}

function toPublic(raw: RawContribution): Contribution {
  const { collectionId: _collectionId, transactionId: _transactionId, ...rest } = raw;
  return rest;
}

function payoutKey(collectionId: string, cycle: number): string {
  return `${collectionId}:${cycle}`;
}

function cycleSummaryFor(collection: Collection, cycle: number, now: Date): CycleSummary {
  const members = membersOf(collection.id);
  return buildCycleSummary({
    collection,
    members,
    contributions: contributionsOf(collection.id),
    cycle,
    currentCycle: currentCycleNumber(collection, members.length, now),
    payoutRecordedAt: store.payouts[payoutKey(collection.id, cycle)] ?? null,
    now,
  });
}

export const mockCollectionsService: CollectionsService = {
  async list() {
    await delay();
    assertCanView();
    const now = new Date();

    const items: CollectionListItem[] = [...store.collections]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((collection) => {
        if (collection.kind === 'care_fund') {
          const summary = careFundSummary(collection, contributionsOf(collection.id));
          return {
            collection,
            careFund: {
              confirmedMinor: summary.confirmedMinor,
              targetMinor: summary.targetMinor,
              progressPercent: summary.progressPercent,
            },
            iqub: null,
          };
        }
        const members = membersOf(collection.id);
        const current = currentCycleNumber(collection, members.length, now);
        const summary = current ? cycleSummaryFor(collection, current, now) : null;
        return {
          collection,
          careFund: null,
          iqub: {
            cycle: current,
            cycleCount: members.length,
            paidCount: summary?.paidCount ?? 0,
            memberCount: members.length,
          },
        };
      });

    return { items, canManage: canManage() };
  },

  async get(id) {
    await delay();
    assertCanView();
    const collection = findCollection(id);
    const now = new Date();

    if (collection.kind === 'care_fund') {
      const contributions = contributionsOf(id).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
      return {
        kind: 'care_fund' as const,
        collection,
        summary: careFundSummary(collection, contributions),
        contributions,
        canManage: canManage(),
      };
    }

    const members = membersOf(id);
    const contributions = contributionsOf(id);
    const current = currentCycleNumber(collection, members.length, now);
    const cycles: CycleSummary[] = [];
    if (current !== null) {
      for (let n = current; n >= 1; n -= 1) {
        cycles.push(cycleSummaryFor(collection, n, now));
      }
    }
    const cycle = cycles[0] ?? null;
    const dueDate = current !== null ? cycleDate(collection, current) : null;

    return {
      kind: 'iqub' as const,
      collection,
      cycleCount: members.length,
      cycle,
      members: members.map((contributor) => ({
        contributor,
        status:
          current !== null && dueDate !== null
            ? memberCycleStatus(contributor.id, current, contributions, dueDate, now)
            : ('due' as const),
        pendingContributionId:
          contributions.find(
            (c) =>
              c.contributorId === contributor.id &&
              c.cycle === current &&
              c.status === 'pending',
          )?.id ?? null,
      })),
      cycles,
      unassigned: contributions
        .filter(
          (c) =>
            c.contributorId === null &&
            (c.status === 'confirmed' || c.status === 'pending'),
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      canManage: canManage(),
    };
  },

  async createCareFund(input) {
    await delay(500);
    assertCanManage();
    const name = checkName(input.name);
    const description = checkDescription(input.description);
    if (input.targetMinor !== null) {
      checkAmount(input.targetMinor);
    }

    store.counters.collection += 1;
    const collection: Collection = {
      id: `col-${store.counters.collection}`,
      kind: 'care_fund',
      name,
      description,
      token: randomToken('col'),
      createdAt: new Date().toISOString(),
      isTest: true,
      targetMinor: input.targetMinor,
      contributionMinor: null,
      frequency: null,
      startDate: null,
    };
    store.collections = [collection, ...store.collections];
    store.members[collection.id] = [];
    return collection;
  },

  async createIqub(input) {
    await delay(500);
    assertCanManage();
    const name = checkName(input.name);
    const description = checkDescription(input.description);
    checkAmount(input.contributionMinor);
    if (!FREQUENCIES.includes(input.frequency)) {
      throw new Error('invalid_frequency');
    }
    if (!(IQUB_START_OFFSET_DAYS as readonly number[]).includes(input.startInDays)) {
      throw new Error('invalid_start');
    }

    store.counters.collection += 1;
    const start = addDays(startOfDay(new Date()), input.startInDays);
    const collection: Collection = {
      id: `col-${store.counters.collection}`,
      kind: 'iqub',
      name,
      description,
      token: randomToken('col'),
      createdAt: new Date().toISOString(),
      isTest: true,
      targetMinor: null,
      contributionMinor: input.contributionMinor,
      frequency: input.frequency,
      startDate: start.toISOString(),
    };
    store.collections = [collection, ...store.collections];
    store.members[collection.id] = [];
    return collection;
  },

  async addMember(collectionId, input) {
    await delay(400);
    assertCanManage();
    const collection = findCollection(collectionId);
    if (collection.kind !== 'iqub') {
      throw new Error('not_an_iqub');
    }
    const name = checkName(input.name);
    const phone = normalizeEthiopianPhone(input.phone);
    if (phone === null) {
      throw new Error('invalid_phone');
    }
    const members = membersOf(collectionId);
    if (members.length >= MAX_IQUB_MEMBERS) {
      throw new Error('too_many_members');
    }
    if (members.some((m) => m.phone === phone)) {
      throw new Error('duplicate_member');
    }

    store.counters.contributor += 1;
    const member: Contributor = {
      id: `mem-${store.counters.contributor}`,
      name,
      phone,
    };
    store.members[collectionId] = [...members, member];
    return member;
  },

  async assignContribution(collectionId, contributionId, contributorId) {
    await delay(350);
    assertCanManage();
    findCollection(collectionId);
    const contribution = store.contributions.find(
      (c) => c.id === contributionId && c.collectionId === collectionId,
    );
    const member = membersOf(collectionId).find((m) => m.id === contributorId);
    if (!contribution || !member) {
      throw new Error('not_found');
    }
    if (
      contribution.contributorId !== null ||
      (contribution.status !== 'confirmed' && contribution.status !== 'pending')
    ) {
      throw new Error('conflict');
    }
    // A member can have only one paid or pending contribution per cycle.
    const alreadyCovered = store.contributions.some(
      (c) =>
        c.collectionId === collectionId &&
        c.contributorId === member.id &&
        c.cycle === contribution.cycle &&
        (c.status === 'confirmed' || c.status === 'pending'),
    );
    if (alreadyCovered) {
      throw new Error('conflict');
    }

    store.contributions = store.contributions.map((c) =>
      c.id === contributionId
        ? {
            ...c,
            contributorId: member.id,
            contributorName: member.name,
            contributorPhone: member.phone,
          }
        : c,
    );
  },

  async recordPayout(collectionId, cycle) {
    await delay(350);
    assertCanManage();
    const collection = findCollection(collectionId);
    if (collection.kind !== 'iqub') {
      throw new Error('not_an_iqub');
    }
    const members = membersOf(collectionId);
    const current = currentCycleNumber(collection, members.length, new Date());
    if (current === null || !Number.isInteger(cycle) || cycle < 1 || cycle > current) {
      throw new Error('invalid_cycle');
    }
    const key = payoutKey(collectionId, cycle);
    if (store.payouts[key]) {
      throw new Error('conflict');
    }
    store.payouts[key] = new Date().toISOString();
  },
};
