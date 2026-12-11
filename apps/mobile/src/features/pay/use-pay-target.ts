import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { PayTarget } from '@/types/domain';

export type PayTargetState =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; target: PayTarget };

/** Asks the server what a scanned code points to, every time the screen opens. */
export function usePayTarget(kind: 'receiver' | 'request', token: string) {
  const [state, setState] = useState<PayTargetState>({ status: 'loading' });
  const mounted = useRef(true);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const target = await services.pay.resolveLink({
        type: kind,
        token,
      });
      if (mounted.current) {
        setState({ status: 'ready', target });
      }
    } catch (error) {
      if (mounted.current) {
        setState({
          status: 'error',
          code: error instanceof Error ? error.message : 'failed',
        });
      }
    }
  }, [kind, token]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  return { state, reload: load };
}
