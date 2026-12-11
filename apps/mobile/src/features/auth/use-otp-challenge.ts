import { useCallback, useState } from 'react';

import { recallChallenge, rememberChallenge } from '@/auth/flow-store';
import { useCountdown } from '@/hooks/use-countdown';
import { services } from '@/services';
import type { OtpChallenge, OtpPurpose } from '@/services/types';

/** Tracks the current code request for a phone number, with the resend countdown. */
export function useOtpChallenge(purpose: OtpPurpose, phone: string) {
  const [challenge, setChallenge] = useState<OtpChallenge | null>(() =>
    recallChallenge(purpose, phone),
  );
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const { remainingMs } = useCountdown(challenge?.resendAvailableAt ?? null);
  const secondsLeft = remainingMs === null ? 0 : Math.ceil(remainingMs / 1000);

  const resend = useCallback(async () => {
    setResending(true);
    setError(null);
    try {
      const next = await services.auth.resendOtp({ phone, purpose });
      rememberChallenge(purpose, phone, next);
      setChallenge(next);
    } catch (e) {
      setError(e);
    } finally {
      setResending(false);
    }
  }, [phone, purpose]);

  return {
    challenge,
    resend,
    resending,
    error,
    secondsLeft,
    canResend: secondsLeft === 0 && !resending,
  };
}
