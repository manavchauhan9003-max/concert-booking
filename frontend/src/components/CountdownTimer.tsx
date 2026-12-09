import { useEffect, useRef } from 'react';
import { AlertCircle, Clock } from 'lucide-react';
import { useCountdown } from '../hooks/useCountdown';
import { formatCountdown } from '../utils/format';

interface CountdownTimerProps {
  expiresAt: string;
  totalDurationSeconds?: number;
  onExpire?: () => void;
  compact?: boolean;
}

export function CountdownTimer({
  expiresAt,
  totalDurationSeconds = 300,
  onExpire,
  compact = false,
}: CountdownTimerProps) {
  const { secondsRemaining, isExpired } = useCountdown(expiresAt, true);
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
  }, [expiresAt]);

  useEffect(() => {
    if (isExpired && !firedRef.current) {
      firedRef.current = true;
      onExpire?.();
    }
  }, [isExpired, onExpire]);

  const progress = Math.min(
    100,
    Math.max(0, (secondsRemaining / totalDurationSeconds) * 100)
  );
  const isUrgent = !isExpired && secondsRemaining <= 60;

  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
          isExpired
            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
            : isUrgent
            ? 'border-amber-500/50 bg-amber-500/15 text-amber-200 animate-pulse'
            : 'border-violet-500/40 bg-violet-500/15 text-violet-200'
        }`}
      >
        <Clock className="h-3.5 w-3.5" />
        <span className="font-mono">
          {isExpired ? 'EXPIRED' : formatCountdown(secondsRemaining)}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border p-4 transition-colors ${
        isExpired
          ? 'border-rose-500/40 bg-rose-950/25'
          : isUrgent
          ? 'border-amber-500/40 bg-amber-950/20'
          : 'border-violet-500/30 bg-violet-950/20'
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              isExpired
                ? 'bg-rose-500/20 text-rose-300'
                : isUrgent
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-violet-500/20 text-violet-300'
            }`}
          >
            {isExpired ? (
              <AlertCircle className="h-5 w-5" />
            ) : (
              <Clock className={`h-5 w-5 ${isUrgent ? 'animate-pulse' : ''}`} />
            )}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {isExpired ? 'Hold Expired' : 'Hold Time Remaining'}
            </p>
            <p className="text-xs text-zinc-400">
              {isExpired
                ? 'Seats have been released back to the arena pool.'
                : 'Complete simulated payment before timer hits 00:00'}
            </p>
          </div>
        </div>

        <div
          className={`font-mono text-2xl font-bold tracking-tight sm:text-3xl ${
            isExpired
              ? 'text-rose-400'
              : isUrgent
              ? 'text-amber-300'
              : 'text-white'
          }`}
        >
          {formatCountdown(secondsRemaining)}
        </div>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full transition-all duration-1000 ease-linear ${
            isExpired
              ? 'bg-rose-500'
              : isUrgent
              ? 'bg-amber-400'
              : 'bg-gradient-to-r from-violet-500 to-fuchsia-500'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
