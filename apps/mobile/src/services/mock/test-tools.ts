import { currentCycleNumber } from '@/lib/collections';
import { MAX_REQUEST_MINOR } from '@/lib/limits';
import { normalizeEthiopianPhone } from '@/lib/phone';
import type { TestToolsService } from '@/services/types';
import type { Transaction } from '@/types/domain';

import {
  assertCanManage,
  contributionsOf,
  findCollection,
  membersOf,
} from './collections-service';
import { delay, withDerivedStatus } from './helpers';
import { addReceivedTransaction, settleTransaction } from './ledger';
import { recordHistory, store, type RawContribution } from './store';

export const mockTestTools: TestToolsService = {
  async simulateCustomerPayment(requestId) {
    await delay(900); // pretend the provider is processing

    const raw = store.requests.find((r) => r.id === requestId);
    if (!raw) {
      throw new Error('not_found');
    }
    // A request can only be paid once, and never after it expired or was cancelled.
    if (withDerivedStatus(raw).status !== 'pending') {
      throw new Error('conflict');
    }
    // Only a connected, turned-on provider can take a payment.
    const provider = store.providers.find((p) => p.status === 'connected');
    if (!provider) {
      throw new Error('no_provider');
    }

    store.counters.transaction += 1;
    const transaction: Transaction = {
      id: `tx-${store.counters.transaction}`,
      direction: 'received',
      counterpartyName: 'Guest payer',
      amountMinor: raw.amountMinor,
      currency: raw.currency,
      status: 'confirmed',
      providerName: provider.name,
      createdAt: new Date().toISOString(),
      reference: `JOP-TEST-${String(store.counters.transaction).padStart(4, '0')}`,
      isTest: true,
      confirmedAt: new Date().toISOString(),
    };

    store.transactions = [transaction, ...store.transactions];
    recordHistory(transaction.id, { kind: 'initiated', at: transaction.createdAt });
    recordHistory(transaction.id, { kind: 'confirmed', at: transaction.createdAt });
    store.requests = store.requests.map((r) =>
      r.id === requestId
        ? { ...r, status: 'paid', transactionId: transaction.id }
        : r,
    );
  },

  async simulateContribution(input) {
    await delay(700);
    assertCanManage();
    const collection = findCollection(input.collectionId);
    const members = membersOf(collection.id);

    let name: string;
    let phone: string;
    let contributorId: string | null = null;
    let cycle: number | null = null;
    let amountMinor: number;

    if (collection.kind === 'iqub') {
      amountMinor = collection.contributionMinor ?? 0;
      cycle = currentCycleNumber(collection, members.length, new Date());
      if (cycle === null) {
        throw new Error('no_members');
      }
      const byId = input.contributorId
        ? members.find((m) => m.id === input.contributorId)
        : undefined;
      if (input.contributorId && !byId) {
        throw new Error('not_found');
      }
      const typedPhone = input.phone ? normalizeEthiopianPhone(input.phone) : null;
      if (!byId && typedPhone === null) {
        throw new Error('invalid_phone');
      }
      // A payer whose phone matches a member is that member; anyone else is unassigned.
      const member = byId ?? members.find((m) => m.phone === typedPhone);
      name = member?.name ?? (input.name?.trim() || 'Unknown payer');
      phone = member?.phone ?? (typedPhone as string);
      contributorId = member?.id ?? null;

      if (contributorId) {
        const covered = contributionsOf(collection.id).some(
          (c) =>
            c.contributorId === contributorId &&
            c.cycle === cycle &&
            (c.status === 'confirmed' || c.status === 'pending'),
        );
        if (covered) {
          throw new Error('conflict');
        }
      }
    } else {
      amountMinor = input.amountMinor ?? 0;
      if (
        !Number.isSafeInteger(amountMinor) ||
        amountMinor <= 0 ||
        amountMinor > MAX_REQUEST_MINOR
      ) {
        throw new Error('invalid_amount');
      }
      const typedPhone = input.phone ? normalizeEthiopianPhone(input.phone) : null;
      if (typedPhone === null) {
        throw new Error('invalid_phone');
      }
      name = input.name?.trim() || 'Guest contributor';
      phone = typedPhone;
    }

    const transaction = addReceivedTransaction({
      counterpartyName: name,
      amountMinor,
      status: input.outcome,
    });

    store.counters.contribution += 1;
    const contribution: RawContribution = {
      id: `con-${store.counters.contribution}`,
      collectionId: collection.id,
      transactionId: transaction.id,
      contributorId,
      contributorName: name,
      contributorPhone: phone,
      cycle,
      amountMinor,
      currency: 'ETB',
      status: input.outcome,
      createdAt: new Date().toISOString(),
    };
    store.contributions = [contribution, ...store.contributions];
  },

  async resolveContribution(contributionId, outcome) {
    await delay(500);
    assertCanManage();
    const contribution = store.contributions.find((c) => c.id === contributionId);
    if (!contribution) {
      throw new Error('not_found');
    }
    // Only a pending contribution can still change; a settled one never flips.
    if (contribution.status !== 'pending') {
      throw new Error('conflict');
    }
    store.contributions = store.contributions.map((c) =>
      c.id === contributionId ? { ...c, status: outcome } : c,
    );
    settleTransaction(contribution.transactionId, outcome);
  },
};
