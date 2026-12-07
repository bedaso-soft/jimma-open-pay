import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { ReceiveOverview } from '@/services/types';

export type ReceiveState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: ReceiveOverview };

export function useReceive() {
  const [state, setState] = useState<ReceiveState>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(async (mode: 'initial' | 'silent') => {
    if (mode === 'initial') {
      setState({ status: 'loading' });
    }
    try {
      const data = await services.receive.getOverview();
      if (mounted.current) {
        hasData.current = true;
        setState({ status: 'ready', data });
      }
    } catch {
      if (mounted.current && mode === 'initial') {
        setState({ status: 'error' });
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Reloads on first show and whenever the screen regains focus, so a request
  // created or paid on another screen appears straight away.
  useFocusEffect(
    useCallback(() => {
      void load(hasData.current ? 'silent' : 'initial');
    }, [load]),
  );

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      setActionFailed(false);
      try {
        await action();
        await load('silent');
      } catch {
        if (mounted.current) {
          setActionFailed(true);
        }
      } finally {
        if (mounted.current) {
          setBusy(false);
        }
      }
    },
    [load],
  );

  return {
    state,
    busy,
    actionFailed,
    reload: () => load('initial'),
    rotate: () => run(() => services.receive.rotateStaticQr()),
    setActive: (active: boolean) =>
      run(() => services.receive.setStaticQrActive(active)),
  };
}
