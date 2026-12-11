import { MAX_PAYMENT_MINOR } from '@/lib/limits';
import type { ParsedPaymentLink } from '@/lib/payment-links';
import type { PayService } from '@/services/types';
import type {
  PaymentAttempt,
  PayTarget,
  PendingReason,
  Receipt,
  Transaction,
} from '@/types/domain';

import { DEMO_RECEIVERS } from './demo-receivers';
import { delay, providerReferenceFor } from './helpers';
import { recordHistory, store, type RawAttempt } from './store';

type Outcome = {
  status: PaymentAttempt['status'];
  pendingReason: PendingReason | null;
};

/**
 * Finds what a scanned code points to, or throws an error code.
 * The app never decides this: it only displays the result.
 */
function findTarget(link: ParsedPaymentLink): PayTarget {
  // Contributions to a Care Fund or Iqub are paid through the guest payment page (web).
  if (link.type === 'collection') {
    throw new Error('not_found');
  }

  if (link.type === 'receiver') {
    // Your own QR cannot be paid by you. A replaced (old) token is simply unknown.
    if (link.token === store.staticQrToken) {
      throw new Error(store.staticQrActive ? 'own_receiver' : 'inactive');
    }
    const demo = DEMO_RECEIVERS.find(
      (d) => d.kind === 'receiver' && d.token === link.token,
    );
    if (!demo) {
      throw new Error('not_found');
    }
    return {
      kind: 'receiver',
      token: demo.token,
      receiverName: demo.name,
      acceptedProviders: demo.accepted,
      request: null,
    };
  }

  const own = store.requests.find((r) => r.token === link.token);
  if (own) {
    throw new Error('own_receiver');
  }
  const demo = DEMO_RECEIVERS.find(
    (d) => d.kind === 'request' && d.token === link.token,
  );
  if (!demo || !demo.request) {
    throw new Error('not_found');
  }
  if (store.demoPaid.has(demo.token)) {
    throw new Error('paid');
  }
  if (new Date(store.demoRequestExpiresAt).getTime() <= Date.now()) {
    throw new Error('expired');
  }
  return {
    kind: 'request',
    token: demo.token,
    receiverName: demo.name,
    acceptedProviders: demo.accepted,
    request: {
      amountMinor: demo.request.amountMinor,
      currency: 'ETB',
      description: demo.request.description,
      reference: demo.request.reference,
      expiresAt: store.demoRequestExpiresAt,
    },
  };
}

/** What the simulated provider reports, based on time since the attempt began. */
function outcomeAt(raw: RawAttempt, elapsedMs: number): Outcome {
  if (elapsedMs < 2000) {
    return { status: 'processing', pendingReason: null };
  }
  switch (raw.scenario) {
    case 'success':
    case 'duplicate':
      return { status: 'confirmed', pendingReason: null };
    case 'failed':
      return { status: 'failed', pendingReason: null };
    case 'delayed':
      return elapsedMs < 9000
        ? { status: 'pending', pendingReason: 'delayed_confirmation' }
        : { status: 'confirmed', pendingReason: null };
    case 'timeout':
      // The provider never answered. Reconciliation finds the real result later.
      return elapsedMs < 15000
        ? { status: 'pending', pendingReason: 'provider_timeout' }
        : { status: 'confirmed', pendingReason: null };
  }
}

function updateTransaction(id: string, patch: Partial<Transaction>) {
  store.transactions = store.transactions.map((tx) =>
    tx.id === id ? { ...tx, ...patch } : tx,
  );
}

/**
 * Applies one provider event exactly once. A repeated event (a duplicate
 * webhook) is recognised by its id and ignored, so it can never create a
 * second confirmation.
 */
function applyEvent(raw: RawAttempt, eventId: string, outcome: Outcome): void {
  if (store.processedEvents.has(eventId)) {
    raw.duplicateCallbackIgnored = true;
    return;
  }
  store.processedEvents.add(eventId);

  raw.status = outcome.status;
  raw.pendingReason = outcome.pendingReason;

  if (outcome.status !== 'processing') {
    recordHistory(raw.transactionId, {
      kind: outcome.status,
      at: new Date().toISOString(),
      pendingReason: outcome.pendingReason,
    });
  }

  if (outcome.status === 'confirmed') {
    updateTransaction(raw.transactionId, {
      status: 'confirmed',
      confirmedAt: new Date().toISOString(),
    });
    if (raw.kind === 'request') {
      store.demoPaid.add(raw.targetToken);
    }
  } else if (outcome.status === 'failed') {
    updateTransaction(raw.transactionId, { status: 'failed' });
  }
}

/** The "verification": moves an attempt forward to whatever the provider reports. */
function sync(raw: RawAttempt): RawAttempt {
  const elapsed = Date.now() - new Date(raw.createdAt).getTime();
  const outcome = outcomeAt(raw, elapsed);

  if (outcome.status !== raw.status || outcome.pendingReason !== raw.pendingReason) {
    const eventId = `${raw.id}:${outcome.status}`;
    applyEvent(raw, eventId, outcome);
    if (raw.scenario === 'duplicate' && outcome.status === 'confirmed') {
      applyEvent(raw, eventId, outcome); // the provider sends it again
    }
  }
  return raw;
}

function toPublic(raw: RawAttempt): PaymentAttempt {
  return {
    id: raw.id,
    status: raw.status,
    pendingReason: raw.pendingReason,
    receiverName: raw.receiverName,
    amountMinor: raw.amountMinor,
    currency: raw.currency,
    providerName: raw.providerName,
    transactionId: raw.transactionId,
    createdAt: raw.createdAt,
    isTest: raw.isTest,
    duplicateCallbackIgnored: raw.duplicateCallbackIgnored,
  };
}

export const mockPayService: PayService = {
  async resolveLink(link) {
    await delay(400);
    return findTarget(link);
  },

  async startPayment(input) {
    await delay(500);

    // Idempotency: the same key always means the same payment.
    const existing = store.attempts.find((a) => a.idempotencyKey === input.idempotencyKey);
    if (existing) {
      const sameAmount = input.kind === 'request' || existing.amountMinor === input.amountMinor;
      if (existing.targetToken !== input.token || existing.providerId !== input.providerId || !sameAmount) {
        throw new Error('idempotency_conflict');
      }
      return toPublic(sync(existing));
    }

    const target = findTarget({ type: input.kind, token: input.token });
    const provider = target.acceptedProviders.find((p) => p.id === input.providerId);
    if (!provider) {
      throw new Error('provider_not_accepted');
    }

    // The server decides the amount of a fixed request; the app's number is ignored.
    const amountMinor = target.request ? target.request.amountMinor : input.amountMinor;
    if (
      !Number.isSafeInteger(amountMinor) ||
      amountMinor <= 0 ||
      amountMinor > MAX_PAYMENT_MINOR
    ) {
      throw new Error('invalid_amount');
    }

    // Before a second try on a fixed request, the earlier attempt must be settled as failed.
    if (target.request) {
      const inFlight = store.attempts.some(
        (a) => a.targetToken === input.token && sync(a).status !== 'failed',
      );
      if (inFlight) {
        throw new Error('attempt_in_progress');
      }
    }

    store.counters.transaction += 1;
    store.counters.attempt += 1;
    const now = new Date().toISOString();

    const transaction: Transaction = {
      id: `tx-${store.counters.transaction}`,
      direction: 'paid',
      counterpartyName: target.receiverName,
      amountMinor,
      currency: 'ETB',
      status: 'pending',
      providerName: provider.name,
      createdAt: now,
      reference: `JOP-TEST-${String(store.counters.transaction).padStart(4, '0')}`,
      isTest: true,
      confirmedAt: null,
    };
    store.transactions = [transaction, ...store.transactions];
    recordHistory(transaction.id, { kind: 'initiated', at: now });

    const raw: RawAttempt = {
      id: `att-${store.counters.attempt}`,
      status: 'processing',
      pendingReason: null,
      receiverName: target.receiverName,
      amountMinor,
      currency: 'ETB',
      providerName: provider.name,
      transactionId: transaction.id,
      createdAt: now,
      isTest: true,
      duplicateCallbackIgnored: false,
      kind: input.kind,
      targetToken: input.token,
      providerId: provider.id,
      idempotencyKey: input.idempotencyKey,
      scenario: input.scenario,
    };
    store.attempts = [raw, ...store.attempts];
    return toPublic(raw);
  },

  async getAttempt(id) {
    await delay(200);
    const raw = store.attempts.find((a) => a.id === id);
    if (!raw) {
      throw new Error('not_found');
    }
    return toPublic(sync(raw));
  },

  async getReceipt(transactionId) {
    await delay(300);
    const tx = store.transactions.find((t) => t.id === transactionId);
    if (!tx) {
      throw new Error('not_found');
    }
    // A receipt exists only after the payment has been verified as confirmed.
    if (tx.status !== 'confirmed') {
      throw new Error('not_confirmed');
    }
    const suffix = tx.reference.replace(/^JOP-TEST-/, '');
    const receipt: Receipt = {
      id: `rcp-${tx.id}`,
      reference: `JOP-RCP-${suffix}`,
      transactionId: tx.id,
      direction: tx.direction,
      counterpartyName: tx.counterpartyName,
      amountMinor: tx.amountMinor,
      currency: tx.currency,
      providerName: tx.providerName,
      providerReference: providerReferenceFor(tx.reference),
      confirmedAt: tx.confirmedAt ?? tx.createdAt,
      isTest: tx.isTest,
    };
    return receipt;
  },

  async listDemoReceivers() {
    await delay(150);
    return DEMO_RECEIVERS.map((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind,
      token: d.token,
      amountMinor: d.request?.amountMinor ?? null,
      paid: d.kind === 'request' && store.demoPaid.has(d.token),
    }));
  },
};
