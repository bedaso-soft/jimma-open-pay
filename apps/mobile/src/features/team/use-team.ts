import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { TeamOverview, WorkspaceRole } from '@/types/domain';

export type TeamState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; overview: TeamOverview };

export function useTeam() {
  const [state, setState] = useState<TeamState>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const mounted = useRef(true);
  const hasData = useRef(false);

  const load = useCallback(async (mode: 'initial' | 'silent') => {
    if (mode === 'initial') {
      setState({ status: 'loading' });
    }
    try {
      const overview = await services.team.list();
      if (mounted.current) {
        hasData.current = true;
        setState({ status: 'ready', overview });
      }
    } catch (error) {
      if (mounted.current && mode === 'initial') {
        setState({
          status: 'error',
          code: error instanceof Error ? error.message : 'failed',
        });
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
    busy,
    errorCode,
    reload: () => load('initial'),
    invite: (name: string, phone: string, role: WorkspaceRole) =>
      run(() => services.team.invite({ name, phone, role })),
    changeRole: (memberId: string, role: WorkspaceRole) =>
      run(() => services.team.changeRole(memberId, role)),
    remove: (memberId: string) => run(() => services.team.remove(memberId)),
  };
}
