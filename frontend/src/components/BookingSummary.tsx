import { AlertCircle, ArrowRight, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';
import { SeatOut } from '../types';
import { MAX_SEATS_PER_HOLD } from '../utils/constants';
import { formatInr, getSeatDemoPrice } from '../utils/format';

interface BookingSummaryProps {
  selectedSeats: SeatOut[];
  onRemoveSeat: (seatId: number) => void;
  onClearAll: () => void;
  onContinue: () => void;
  submitting: boolean;
  conflictMessage: string | null;
  onDismissConflict: () => void;
}

export function BookingSummary({
  selectedSeats,
  onRemoveSeat,
  onClearAll,
  onContinue,
  submitting,
  conflictMessage,
  onDismissConflict,
}: BookingSummaryProps) {
  const subtotal = selectedSeats.reduce(
    (sum, s) => sum + getSeatDemoPrice(s.section),
    0
  );
  const progressPct = Math.min(100, (selectedSeats.length / MAX_SEATS_PER_HOLD) * 100);

  return (
    <aside className="rounded-2xl border border-white/10 bg-[#0e0e18] p-5 shadow-2xl lg:sticky lg:top-24">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-white">
            Your Selection
          </h2>
          <p className="text-xs text-zinc-400">
            Hold locks seats for 5 minutes
          </p>
        </div>
        <span className="rounded-full border border-violet-500/40 bg-violet-500/15 px-3 py-1 font-mono text-xs font-semibold text-violet-200">
          {selectedSeats.length} / {MAX_SEATS_PER_HOLD}
        </span>
      </div>

      {/* Seat Limit Progress */}
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* 409 Conflict Banner */}
      {conflictMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div className="flex-1 leading-relaxed">{conflictMessage}</div>
          <button
            type="button"
            onClick={onDismissConflict}
            aria-label="Dismiss conflict message"
            className="text-rose-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Selected Seats List */}
      {selectedSeats.length === 0 ? (
        <div className="my-6 rounded-xl border border-dashed border-white/10 bg-black/25 px-4 py-8 text-center">
          <p className="text-sm font-medium text-zinc-300">No seats selected yet</p>
          <p className="mt-1 text-xs text-zinc-500">
            Click any light-colored seat on the arena map to add up to {MAX_SEATS_PER_HOLD} seats.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Seats ({selectedSeats.length})
            </span>
            <button
              type="button"
              onClick={onClearAll}
              disabled={submitting}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-rose-300 disabled:opacity-40"
            >
              <Trash2 className="h-3 w-3" />
              Clear all
            </button>
          </div>

          <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {selectedSeats.map((seat) => (
              <li
                key={seat.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md bg-violet-500/20 px-2 py-0.5 font-semibold text-violet-200">
                    {seat.section}
                  </span>
                  <span className="text-zinc-200">
                    Row <strong className="text-white">{seat.row}</strong> • Seat{' '}
                    <strong className="text-white">#{seat.seat_number}</strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-zinc-300">
                    {formatInr(getSeatDemoPrice(seat.section))}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveSeat(seat.id)}
                    disabled={submitting}
                    aria-label={`Remove ${seat.section} Row ${seat.row} Seat ${seat.seat_number}`}
                    className="rounded p-1 text-zinc-500 transition hover:bg-white/10 hover:text-rose-300 disabled:opacity-40"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Subtotal & CTA */}
      <div className="mt-5 border-t border-white/10 pt-4">
        <div className="flex items-baseline justify-between">
          <div>
            <span className="text-sm text-zinc-300">Demo Subtotal</span>
            <p className="text-[10px] text-zinc-500">
              Frontend demo pricing
            </p>
          </div>
          <span className="font-display text-2xl font-bold text-white">
            {formatInr(subtotal)}
          </span>
        </div>

        <button
          type="button"
          onClick={onContinue}
          disabled={selectedSeats.length === 0 || submitting}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Reserving Seats…</span>
            </>
          ) : (
            <>
              <span>Continue & Hold Seats</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-violet-400" />
          <span>Atomic PostgreSQL lock — all seats or none</span>
        </div>
      </div>
    </aside>
  );
}
