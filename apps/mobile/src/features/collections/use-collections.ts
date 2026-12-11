import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { CollectionListItem } from '@/types/domain';

export type CollectionsState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; items: CollectionListItem[]; canManage: boolean };

export function useCollections() {
  const [state, setState] = useState<CollectionsState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'silent') => {
    if (mode === 'refresh') {
      setRefreshing(true);
    } else if (mode === 'initial') {
      setState({ status: 'loading' });
    }
    try {
      const { items, canManage } = await services.collections.list();
      if (mounted.current) {
        hasData.current = true;
        setState({ status: 'ready', items, canManage });
      }
    } catch (error) {
      if (mounted.current && mode !== 'silent') {
        setState({
          status: 'error',
          code: error instanceof Error ? error.message : 'failed',
        });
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

  useFocusEffect(
    useCallback(() => {
      void load(hasData.current ? 'silent' : 'initial');
    }, [load]),
  );

  return {
    state,
    refreshing,
    reload: () => load('initial'),
    refresh: () => load('refresh'),
  };
}
