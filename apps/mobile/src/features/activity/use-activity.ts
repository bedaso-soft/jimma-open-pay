import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import { useSession } from '@/session/session-context';
import type { Transaction } from '@/types/domain';

export type ActivityState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; transactions: Transaction[] };

type LoadMode = 'initial' | 'refresh' | 'silent';

export function useActivity() {
  const [state, setState] = useState<ActivityState>({ status: 'loading' });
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
      const transactions = await services.activity.listTransactions();
      if (mounted.current) {
        hasData.current = true;
        setState({ status: 'ready', transactions });
      }
    } catch {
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

  // Reloads quietly whenever the tab regains focus, so a payment made on
  // another screen shows up without any manual refresh.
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
