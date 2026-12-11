import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { SimulateContributionInput } from '@/services/types';
import type { CollectionDetail } from '@/types/domain';

export type CollectionState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; detail: CollectionDetail };

export function useCollection(id: string) {
  const [state, setState] = useState<CollectionState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent') => {
      if (mode === 'refresh') {
        setRefreshing(true);
      } else if (mode === 'initial') {
        setState({ status: 'loading' });
      }
      try {
        const detail = await services.collections.get(id);
        if (mounted.current) {
          hasData.current = true;
          setState({ status: 'ready', detail });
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
    },
    [id],
  );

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

  /** Runs a change, then reloads. Returns true when it worked. */
  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setErrorCode(null);
      let ok = true;
      try {
        await action();
      } catch (error) {
        ok = false;
        if (mounted.current) {
          setErrorCode(error instanceof Error ? error.message : 'failed');
        }
      }
      // Reload either way, so a refused change is replaced by the current truth.
      await load('silent');
      if (mounted.current) {
        setBusy(false);
      }
      return ok;
    },
    [load],
  );

  return {
    state,
    refreshing,
    busy,
    errorCode,
    reload: () => load('initial'),
    refresh: () => load('refresh'),
    addMember: (name: string, phone: string) =>
      run(() => services.collections.addMember(id, { name, phone })),
    assign: (contributionId: string, contributorId: string) =>
      run(() => services.collections.assignContribution(id, contributionId, contributorId)),
    recordPayout: (cycle: number) =>
      run(() => services.collections.recordPayout(id, cycle)),
    simulate: (input: Omit<SimulateContributionInput, 'collectionId'>) =>
      run(() => services.testTools.simulateContribution({ ...input, collectionId: id })),
    resolve: (contributionId: string, outcome: 'confirmed' | 'failed') =>
      run(() => services.testTools.resolveContribution(contributionId, outcome)),
  };
}
