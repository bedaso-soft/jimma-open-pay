import { isSameDay, startOfDay } from '@/lib/time';
import type { HomeService } from '@/services/types';
import type { DailyTotal, HomeSummary } from '@/types/domain';

import {
  buildMockTransactions,
  mockProviders,
  mockUser,
  mockWorkspace,
} from './data';

function delay(ms = 400): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const mockHomeService: HomeService = {
  async getSession() {
    await delay();
    return { user: mockUser, workspace: mockWorkspace };
  },

  async getSummary() {
    await delay();
    const now = new Date();
    const transactions = buildMockTransactions();

    // Only confirmed payments count toward the total. Pending is reported
    // separately and is never added into the confirmed amount.
    const confirmedToday = transactions.filter(
      (tx) => tx.status === 'confirmed' && isSameDay(new Date(tx.createdAt), now),
    );
    const pending = transactions.filter((tx) => tx.status === 'pending');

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
    await delay();
    return buildMockTransactions()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async getWeeklyTotals() {
    await delay();
    const transactions = buildMockTransactions();
    const today = startOfDay(new Date());
    const totals: DailyTotal[] = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(today);
      day.setDate(today.getDate() - offset);

      const confirmedMinor = transactions
        .filter(
          (tx) =>
            tx.status === 'confirmed' && isSameDay(new Date(tx.createdAt), day),
        )
        .reduce((sum, tx) => sum + tx.amountMinor, 0);

      totals.push({ dateISO: day.toISOString(), confirmedMinor });
    }
    return totals;
  },

  async getProviders() {
    await delay();
    return mockProviders;
  },

  async getUnreadNotificationCount() {
    await delay(150);
    return 2;
  },
};
