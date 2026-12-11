import { useCallback, useEffect, useRef, useState } from 'react';

import { services } from '@/services';
import type { PaymentAttempt } from '@/types/domain';

const POLL_INTERVAL_MS = 1500;

/**
 * Asks the server for the verified status of a payment, again and again,
 * until it is confirmed or failed. The app never decides the result itself.
 */
export function usePaymentStatus(id: string) {
  const [attempt, setAttempt] = useState<PaymentAttempt | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    setChecking(true);
    try {
      const latest = await services.pay.getAttempt(id);
      if (mounted.current) {
        setAttempt(latest);
        setLoadFailed(false);
      }
    } catch {
      if (mounted.current) {
        setLoadFailed(true);
      }
    } finally {
      if (mounted.current) {
        setChecking(false);
      }
    }
  }, [id]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  const isFinal = attempt?.status === 'confirmed' || attempt?.status === 'failed';

  useEffect(() => {
    if (isFinal) {
      return;
    }
    const timer = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isFinal, refresh]);

  return { attempt, loadFailed, checking, isFinal, refresh };
}
