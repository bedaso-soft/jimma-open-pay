import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { TransactionDetail } from '@/types/domain';

export type TransactionState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; detail: TransactionDetail };

export function useTransaction(id: string) {
  const [state, setState] = useState<TransactionState>({ status: 'loading' });
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(
    async (mode: 'initial' | 'silent') => {
      if (mode === 'initial') {
        setState({ status: 'loading' });
      }
      try {
        const detail = await services.activity.getTransaction(id);
        if (mounted.current) {
          hasData.current = true;
          setState({ status: 'ready', detail });
        }
      } catch {
        if (mounted.current && mode === 'initial') {
          setState({ status: 'error' });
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

  // Reloads when you come back, for example from the payment status screen.
  useFocusEffect(
    useCallback(() => {
      void load(hasData.current ? 'silent' : 'initial');
    }, [load]),
  );

  return { state, reload: () => load('initial') };
}
