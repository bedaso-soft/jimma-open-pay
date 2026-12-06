import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type {
  DailyTotal,
  HomeSummary,
  ProviderConnection,
  Transaction,
  UserProfile,
  Workspace,
} from '@/types/domain';

export type HomeData = {
  user: UserProfile;
  workspace: Workspace;
  summary: HomeSummary;
  recent: Transaction[];
  weekly: DailyTotal[];
  providers: ProviderConnection[];
  unreadCount: number;
};

export type HomeState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: HomeData };

const RECENT_LIMIT = 5;

export function useHomeData() {
  const [state, setState] = useState<HomeState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async (mode: 'initial' | 'refresh') => {
    if (mode === 'refresh') {
      setRefreshing(true);
    } else {
      setState({ status: 'loading' });
    }

    try {
      const { user, workspace } = await services.home.getSession();
      const [summary, recent, weekly, providers, unreadCount] =
        await Promise.all([
          services.home.getSummary(workspace.id),
          services.home.getRecentTransactions(workspace.id, RECENT_LIMIT),
          services.home.getWeeklyTotals(workspace.id),
          services.home.getProviders(workspace.id),
          services.home.getUnreadNotificationCount(),
        ]);

      if (mounted.current) {
        setState({
          status: 'ready',
          data: { user, workspace, summary, recent, weekly, providers, unreadCount },
        });
      }
    } catch {
      if (mounted.current) {
        setState({ status: 'error' });
      }
    } finally {
      if (mounted.current) {
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load('initial');
    return () => {
      mounted.current = false;
    };
  }, [load]);

  return {
    state,
    refreshing,
    reload: () => load('initial'),
    refresh: () => load('refresh'),
  };
}
