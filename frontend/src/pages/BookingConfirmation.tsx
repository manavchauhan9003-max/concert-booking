import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  Home,
  MapPin,
  Ticket,
} from 'lucide-react';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { useBooking } from '../context/BookingContext';
import { getBooking, normalizeApiError } from '../services/api';
import { BookingOut, PaymentOut } from '../types';
import { SAMPLE_CONCERT_METADATA } from '../utils/constants';
import { formatInr, formatTimestamp, getSeatDemoPrice } from '../utils/format';

interface LocationState {
  paymentResult?: PaymentOut;
}

export function BookingConfirmation() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { lastConfirmedBookings } = useBooking();

  const statePayment = (location.state as LocationState | null)?.paymentResult;
  const bookingsParam = searchParams.get('bookings') || '';
  const queryIds = useMemo(
    () =>
      bookingsParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [bookingsParam]
  );

  const [bookings, setBookings] = useState<BookingOut[]>(() => {
    if (statePayment?.bookings?.length) return statePayment.bookings;
    if (lastConfirmedBookings.length) return lastConfirmedBookings;
    return [];
  });
  const [loading, setLoading] = useState<boolean>(bookings.length === 0 && queryIds.length > 0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (bookings.length > 0 || queryIds.length === 0) return;

    let cancelled = false;
    const loadFromBackend = async () => {
      setLoading(true);
      setError(null);
      try {
        const fetched = await Promise.all(queryIds.map((id) => getBooking(id)));
        if (!cancelled) {
          setBookings(fetched);
        }
      } catch (err) {
        if (!cancelled) {
          setError(normalizeApiError(err).message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadFromBackend();
    return () => {
      cancelled = true;
    };
  }, [bookings.length, queryIds]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <LoadingState variant="checkout" message="Loading confirmed booking records…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <ErrorState
          title="Could not load booking confirmation"
          message={error}
        />
      </div>
    );
  }

  if (bookings.length === 0) {
    return (
      <div className="animate-page-enter mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-white/10 bg-[#0d0d17] p-10">
          <h1 className="font-display text-2xl font-bold text-white">
            No Booking Confirmation Found
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            View your saved tickets in My Bookings or explore seats for Live in Concert 2027.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/bookings"
              className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
            >
              View My Bookings
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-white/10"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const primary = bookings[0];
  const paymentStatusLabel = statePayment?.payment?.status || 'SUCCEEDED';

  return (
    <div className="animate-page-enter mx-auto max-w-3xl px-4 py-10 sm:px-6">
      {/* Success Header */}
      <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-emerald-950/35 via-[#0e0e19] to-[#0c0c14] p-8 text-center shadow-2xl">
        <div className="animate-check-pop mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 ring-4 ring-emerald-500/20">
          <CheckCircle2 className="h-9 w-9" />
        </div>

        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
          Payment Status: {paymentStatusLabel}
        </span>

        <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
          Booking Confirmed!
        </h1>
        <p className="mt-2 text-sm text-zinc-300">
          {bookings.length} seat{bookings.length === 1 ? '' : 's'} locked and permanently booked for{' '}
          <strong className="text-white">{SAMPLE_CONCERT_METADATA.title}</strong>.
        </p>

        {/* Event & Hold Metadata */}
        <div className="mt-6 grid gap-3 rounded-2xl border border-white/10 bg-black/35 p-4 text-left text-xs sm:grid-cols-2">
          <div>
            <span className="text-zinc-500">Hold Reference</span>
            <p className="mt-0.5 break-all font-mono text-zinc-200">
              {primary.hold_id}
            </p>
          </div>
          <div>
            <span className="text-zinc-500">User ID</span>
            <p className="mt-0.5 break-all font-mono text-zinc-200">
              {primary.user_id}
            </p>
          </div>
          <div>
            <span className="text-zinc-500">Booking Date</span>
            <p className="mt-0.5 font-medium text-zinc-200">
              {formatTimestamp(primary.created_at)}
            </p>
          </div>
          <div>
            <span className="text-zinc-500">Venue (Sample)</span>
            <p className="mt-0.5 flex items-center gap-1 font-medium text-zinc-200">
              <MapPin className="h-3.5 w-3.5 text-violet-400" />
              {SAMPLE_CONCERT_METADATA.sampleVenue}
            </p>
          </div>
        </div>
      </div>

      {/* Individual Confirmed Seat Tickets */}
      <div className="mt-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            Confirmed Passes ({bookings.length})
          </h2>
          <span className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Calendar className="h-3.5 w-3.5 text-violet-400" />
            {SAMPLE_CONCERT_METADATA.sampleDate} (Sample)
          </span>
        </div>

        {bookings.map((booking) => (
          <div
            key={booking.id}
            className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#0d0d17] p-5 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300">
                <Ticket className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-violet-500/20 px-2 py-0.5 text-xs font-bold text-violet-200">
                    {booking.seat.section}
                  </span>
                  <span className="font-display text-base font-bold text-white">
                    Row {booking.seat.row} • Seat #{booking.seat.seat_number}
                  </span>
                  <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    {booking.payment_status}
                  </span>
                </div>
                <p className="mt-1.5 break-all font-mono text-xs text-zinc-400">
                  Booking Ref: <span className="text-zinc-200">{booking.id}</span>
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className="font-mono text-base font-bold text-white">
                {formatInr(getSeatDemoPrice(booking.seat.section))}
              </p>
              <p className="text-[11px] text-zinc-500">Demo face value</p>
            </div>
          </div>
        ))}
      </div>

      {/* Navigation Actions */}
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <Link
          to="/bookings"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-600/25 transition hover:from-violet-500 hover:to-fuchsia-500"
        >
          <Ticket className="h-4 w-4" />
          <span>View My Bookings</span>
        </Link>
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-6 py-3.5 text-sm font-semibold text-zinc-200 transition hover:bg-white/10"
        >
          <Home className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>
      </div>
    </div>
  );
}
