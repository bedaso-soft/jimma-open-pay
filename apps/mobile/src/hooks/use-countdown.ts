import { useEffect, useRef, useState } from 'react';

/**
 * Counts down to an ISO timestamp, ticking once a second.
 * Pass null to switch it off. `onExpire` fires once when the time runs out.
 */
export function useCountdown(expiresAtISO: string | null, onExpire?: () => void) {
  const target = expiresAtISO ? new Date(expiresAtISO).getTime() : null;
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  const latestOnExpire = useRef(onExpire);

  useEffect(() => {
    latestOnExpire.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    fired.current = false;
    if (target === null) {
      return;
    }
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [target]);

  const remainingMs = target === null ? null : Math.max(0, target - now);
  const expired = remainingMs === 0;

  useEffect(() => {
    if (expired && !fired.current) {
      fired.current = true;
      latestOnExpire.current?.();
    }
  }, [expired]);

  return { remainingMs, expired };
}
