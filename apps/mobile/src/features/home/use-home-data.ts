import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import { useSession } from '@/session/session-context';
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

type LoadMode = 'initial' | 'refresh' | 'silent';

const RECENT_LIMIT = 5;

export function useHomeData() {
  const [state, setState] = useState<HomeState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const hasData = useRef(false);
  const { workspace } = useSession();
  const lastWorkspaceId = useRef(workspace.id);

  const load = useCallback(async (mode: LoadMode) => {
    if (mode === 'refresh') {
      setRefreshing(true);
    } else if (mode === 'initial') {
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
        hasData.current = true;
        setState({
          status: 'ready',
          data: { user, workspace, summary, recent, weekly, providers, unreadCount },
        });
      }
    } catch {
      // A failed silent refresh keeps showing the data we already have.
      if (mounted.current && mode !== 'silent') {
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
    return () => {
      mounted.current = false;
    };
  }, []);

  // Runs when the screen first appears and every time it regains focus, so
  // changes made on other screens (for example connecting a provider) show up.
  useFocusEffect(
    useCallback(() => {
      // A different workspace means different data: start over with a spinner.
      const switched = lastWorkspaceId.current !== workspace.id;
      lastWorkspaceId.current = workspace.id;
      void load(hasData.current && !switched ? 'silent' : 'initial');
    }, [load, workspace.id]),
  );

  return {
    state,
    refreshing,
    reload: () => load('initial'),
    refresh: () => load('refresh'),
  };
}
