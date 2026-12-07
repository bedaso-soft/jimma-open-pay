import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { PaymentRequest } from '@/types/domain';

export type RequestState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: PaymentRequest };

export function useRequest(id: string) {
  const [state, setState] = useState<RequestState>({ status: 'loading' });
  const [busy, setBusy] = useState<'cancel' | 'simulate' | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const mounted = useRef(true);

  const load = useCallback(
    async (mode: 'initial' | 'silent') => {
      if (mode === 'initial') {
        setState({ status: 'loading' });
      }
      try {
        const data = await services.receive.getRequest(id);
        if (mounted.current) {
          setState({ status: 'ready', data });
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
    void load('initial');
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const run = useCallback(
    async (kind: 'cancel' | 'simulate', action: () => Promise<void>) => {
      setBusy(kind);
      setErrorCode(null);
      try {
        await action();
      } catch (error) {
        if (mounted.current) {
          setErrorCode(error instanceof Error ? error.message : 'failed');
        }
      }
      await load('silent');
      if (mounted.current) {
        setBusy(null);
      }
    },
    [load],
  );

  return {
    state,
    busy,
    errorCode,
    reload: () => load('initial'),
    refreshSilently: () => load('silent'),
    cancel: () => run('cancel', () => services.receive.cancelRequest(id)),
    simulatePayment: () =>
      run('simulate', () => services.testTools.simulateCustomerPayment(id)),
  };
}
