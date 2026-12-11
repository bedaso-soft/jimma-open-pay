import { isSameDay, startOfDay } from '@/lib/time';
import type { HomeService } from '@/services/types';
import type { DailyTotal, HomeSummary } from '@/types/domain';

import { delay } from './helpers';
import { store } from './store';
import { activeUser, activeWorkspace } from './workspaces';

export const mockHomeService: HomeService = {
  async getSession() {
    await delay(400);
    return { user: activeUser(), workspace: { ...activeWorkspace() } };
  },

  async getSummary() {
    await delay(400);
    const now = new Date();

    // Only confirmed payments count toward the total. Pending is reported
    // separately and is never added into the confirmed amount.
    const confirmedToday = store.transactions.filter(
      (tx) =>
        tx.direction === 'received' &&
        tx.status === 'confirmed' &&
        isSameDay(new Date(tx.createdAt), now),
    );
    const pending = store.transactions.filter(
      (tx) => tx.direction === 'received' && tx.status === 'pending',
    );

    const summary: HomeSummary = {
      confirmedMinor: confirmedToday.reduce((sum, tx) => sum + tx.amountMinor, 0),
      confirmedCount: confirmedToday.length,
      pendingMinor: pending.reduce((sum, tx) => sum + tx.amountMinor, 0),
      pendingCount: pending.length,
      currency: 'ETB',
    };
    return summary;
  },

  async getRecentTransactions(_workspaceId, limit) {
    await delay(400);
    return [...store.transactions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async getWeeklyTotals() {
    await delay(400);
    const today = startOfDay(new Date());
    const totals: DailyTotal[] = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(today);
      day.setDate(today.getDate() - offset);

      const confirmedMinor = store.transactions
        .filter(
          (tx) =>
            tx.direction === 'received' &&
            tx.status === 'confirmed' &&
            isSameDay(new Date(tx.createdAt), day),
        )
        .reduce((sum, tx) => sum + tx.amountMinor, 0);

      totals.push({ dateISO: day.toISOString(), confirmedMinor });
    }
    return totals;
  },

  async getProviders() {
    await delay(400);
    return [...store.providers];
  },

  async getUnreadNotificationCount() {
    await delay(150);
    return 2;
  },
};
