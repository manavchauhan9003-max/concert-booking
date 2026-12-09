import { useEffect, useState } from 'react';
import { computeSecondsRemaining } from '../utils/format';

/**
 * Derives remaining seconds directly from the backend's ISO `expires_at` timestamp,
 * ticking once per second so page refreshes resume accurately.
 */
export function useCountdown(expiresAt: string | null | undefined, enabled = true) {
  const [secondsRemaining, setSecondsRemaining] = useState<number>(() =>
    expiresAt && enabled ? computeSecondsRemaining(expiresAt) : 0
  );

  useEffect(() => {
    if (!expiresAt || !enabled) {
      setSecondsRemaining(0);
      return;
    }

    const update = () => {
      setSecondsRemaining(computeSecondsRemaining(expiresAt));
    };

    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, enabled]);

  return {
    secondsRemaining,
    isExpired: Boolean(expiresAt) && enabled && secondsRemaining <= 0,
  };
}
