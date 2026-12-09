import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
  Ticket,
  Trash2,
} from 'lucide-react';
import { ConfirmCancelModal } from '../components/ConfirmCancelModal';
import { CountdownTimer } from '../components/CountdownTimer';
import { LoadingState } from '../components/LoadingState';
import { useBooking } from '../context/BookingContext';
import { useCountdown } from '../hooks/useCountdown';
import { ApiRequestError, normalizeApiError } from '../services/api';
import { SAMPLE_CONCERT_METADATA } from '../utils/constants';
import {
  calculateDemoPricing,
  formatInr,
  getSeatDemoPrice,
} from '../utils/format';

export function Checkout() {
  const navigate = useNavigate();
  const {
    activeHold,
    hydratingHold,
    refreshActiveHold,
    paymentSubmitting,
    submitPayment,
    cancelSubmitting,
    submitCancel,
    dismissActiveHold,
  } = useBooking();

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const isHoldActiveStatus = activeHold?.status === 'ACTIVE';
  const { isExpired: timerExpired } = useCountdown(
    isHoldActiveStatus ? activeHold.expires_at : null,
    isHoldActiveStatus
  );

  // Sync hold state on mount
  useEffect(() => {
    void refreshActiveHold();
  }, [refreshActiveHold]);

  const handleTimerExpire = useCallback(() => {
    if (activeHold?.hold_id) {
      void refreshActiveHold(activeHold.hold_id);
    }
  }, [activeHold?.hold_id, refreshActiveHold]);

  if (hydratingHold) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <LoadingState variant="checkout" message="Verifying your seat hold with the server…" />
      </div>
    );
  }

  if (!activeHold) {
    return (
      <div className="animate-page-enter mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-white/10 bg-[#0d0d17] p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
            <Ticket className="h-7 w-7" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-white">
            No Active Seat Hold
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Select up to 10 seats on the interactive arena map to create a 5-minute hold before checking out.
          </p>
          <Link
            to="/seats"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3 text-sm font-bold text-white transition hover:from-violet-500 hover:to-fuchsia-500"
          >
            <span>Browse Available Seats</span>
          </Link>
        </div>
      </div>
    );
  }

  const isExpired = activeHold.status === 'EXPIRED' || (isHoldActiveStatus && timerExpired);
  const isConfirmed = activeHold.status === 'CONFIRMED';
  const isCancelled = activeHold.status === 'CANCELLED';
  const canPay = isHoldActiveStatus && !isExpired && !paymentSubmitting && !cancelSubmitting;

  const { subtotal, convenienceFee, total } = calculateDemoPricing(activeHold.seats);

  const handlePayNow = async () => {
    if (!canPay) return;
    setCheckoutError(null);

    try {
      const result = await submitPayment(activeHold.hold_id);
      if (result) {
        const ids = result.bookings.map((b) => b.id).join(',');
        navigate(`/confirmation?bookings=${encodeURIComponent(ids)}`, {
          state: { paymentResult: result },
        });
      }
    } catch (err) {
      const apiErr = err instanceof ApiRequestError ? err : normalizeApiError(err);
      setCheckoutError(apiErr.message);
    }
  };

  const handleConfirmCancel = async () => {
    const ok = await submitCancel(activeHold.hold_id);
    if (ok) {
      setCancelModalOpen(false);
      navigate('/seats');
    }
  };

  return (
    <div className="animate-page-enter mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/seats"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Seat Map
          </Link>
          <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
            Checkout & Simulated Payment
          </h1>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            isExpired
              ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              : isConfirmed
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Hold Status: {isExpired ? 'EXPIRED' : activeHold.status}
        </span>
      </div>

      {/* Countdown Timer */}
      <CountdownTimer
        expiresAt={activeHold.expires_at}
        onExpire={handleTimerExpire}
      />

      {/* Expired Hold Banner */}
      {(isExpired || isCancelled) && (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  {isCancelled ? 'This Hold Was Cancelled' : 'Your 5-Minute Hold Has Expired'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-rose-200/90">
                  The seats have been released back to PostgreSQL availability. Expired holds
                  cannot proceed to payment—please select seats again.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                dismissActiveHold();
                navigate('/seats');
              }}
              className="shrink-0 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-rose-500"
            >
              Select Seats Again
            </button>
          </div>
        </div>
      )}

      {/* Payment / Conflict Error Banner */}
      {checkoutError && !isExpired && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold text-white">Payment could not be completed</p>
            <p className="mt-0.5 text-xs text-rose-200/90">{checkoutError}</p>
          </div>
        </div>
      )}

      {/* Main Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: Hold & Seat Details */}
        <div className="space-y-5 lg:col-span-7">
          {/* Hold Metadata Card */}
          <div className="rounded-2xl border border-white/10 bg-[#0d0d17] p-5">
            <h2 className="font-display text-base font-bold text-white">
              Reservation Confirmation
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {SAMPLE_CONCERT_METADATA.title} • {SAMPLE_CONCERT_METADATA.sampleVenue} (Sample)
            </p>

            <dl className="mt-4 grid gap-3 rounded-xl border border-white/5 bg-black/30 p-3.5 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-zinc-500">Hold ID</dt>
                <dd className="mt-0.5 break-all font-mono text-zinc-200">
                  {activeHold.hold_id}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Guest User ID</dt>
                <dd className="mt-0.5 break-all font-mono text-zinc-200">
                  {activeHold.user_id}
                </dd>
              </div>
            </dl>

            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Held Seats ({activeHold.seats.length})
            </h3>
            <ul className="mt-2.5 divide-y divide-white/5 rounded-xl border border-white/10 bg-black/25">
              {activeHold.seats.map((seat) => (
                <li
                  key={seat.id}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-200">
                      {seat.section}
                    </span>
                    <div>
                      <p className="font-medium text-white">
                        Row {seat.row} • Seat #{seat.seat_number}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500">
                        Seat ID: {seat.id}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold text-zinc-200">
                    {formatInr(getSeatDemoPrice(seat.section))}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Simulated Payment Notice */}
          <div className="flex items-start gap-3 rounded-2xl border border-violet-500/25 bg-violet-950/20 p-4 text-xs text-zinc-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
            <div className="leading-relaxed">
              <strong className="text-white">Simulated Payment Mode:</strong> This checkout
              demonstrates atomic reservation confirmation. No real payment gateway is charged and
              no real money leaves any account. Retrying a failed request reuses the exact same{' '}
              <code className="text-violet-200">Idempotency-Key</code> to prevent duplicate bookings.
            </div>
          </div>
        </div>

        {/* Right: Order Total & Actions */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-white/10 bg-[#0d0d17] p-6 shadow-2xl lg:sticky lg:top-24">
            <h2 className="font-display text-lg font-bold text-white">
              Order Summary
            </h2>

            <div className="mt-4 space-y-3 border-b border-white/10 pb-4 text-sm">
              <div className="flex items-center justify-between text-zinc-300">
                <span>
                  Tickets Subtotal ({activeHold.seats.length} seat
                  {activeHold.seats.length === 1 ? '' : 's'})
                </span>
                <span className="font-mono">{formatInr(subtotal)}</span>
              </div>

              <div className="flex items-start justify-between text-zinc-300">
                <div>
                  <span>Convenience Fee (5%)</span>
                  <p className="text-[11px] text-zinc-500">
                    Frontend demonstration value
                  </p>
                </div>
                <span className="font-mono">{formatInr(convenienceFee)}</span>
              </div>
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <div>
                <span className="text-sm font-semibold text-white">Total Amount</span>
                <p className="text-[11px] text-zinc-500">Simulated charge only</p>
              </div>
              <span className="font-display text-3xl font-bold text-white">
                {formatInr(total)}
              </span>
            </div>

            <button
              type="button"
              onClick={handlePayNow}
              disabled={!canPay}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {paymentSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Confirming Payment…</span>
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4" />
                  <span>Pay Now (Simulated)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCancelModalOpen(true)}
              disabled={!isHoldActiveStatus || isExpired || paymentSubmitting || cancelSubmitting}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs font-semibold text-zinc-300 transition hover:border-rose-500/40 hover:bg-rose-950/30 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Cancel Hold & Release Seats</span>
            </button>

            <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-zinc-500">
              <Lock className="h-3.5 w-3.5 text-violet-400" />
              <span>Protected by PostgreSQL Serializable Row Locks</span>
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Idempotency-Key enforced</span>
            </div>
          </div>
        </div>
      </div>

      <ConfirmCancelModal
        open={cancelModalOpen}
        seatCount={activeHold.seats.length}
        loading={cancelSubmitting}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelModalOpen(false)}
      />
    </div>
  );
}
