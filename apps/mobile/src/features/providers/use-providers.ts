import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { ProvidersOverview } from '@/services/types';

export type ProvidersState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: ProvidersOverview };

export function useProviders() {
  const [state, setState] = useState<ProvidersState>({ status: 'loading' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionFailed, setActionFailed] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await services.providers.getOverview();
      if (mounted.current) {
        setState({ status: 'ready', data });
      }
    } catch {
      if (mounted.current) {
        setState({ status: 'error' });
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const run = useCallback(
    async (providerId: string, action: () => Promise<void>) => {
      setBusyId(providerId);
      setActionFailed(false);
      try {
        await action();
        await load();
      } catch {
        if (mounted.current) {
          setActionFailed(true);
        }
      } finally {
        if (mounted.current) {
          setBusyId(null);
        }
      }
    },
    [load],
  );

  return {
    state,
    busyId,
    actionFailed,
    reload: () => {
      setState({ status: 'loading' });
      return load();
    },
    connect: (id: string) => run(id, () => services.providers.connect(id)),
    finishSetup: (id: string) => run(id, () => services.providers.finishSetup(id)),
    setEnabled: (id: string, enabled: boolean) =>
      run(id, () => services.providers.setEnabled(id, enabled)),
  };
}
