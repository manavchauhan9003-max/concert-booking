import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Info,
  RefreshCw,
  Search,
  Ticket,
} from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { useBooking } from '../context/BookingContext';
import { getBooking, normalizeApiError } from '../services/api';
import { BookingOut } from '../types';
import { SAMPLE_CONCERT_METADATA } from '../utils/constants';
import { formatInr, formatTimestamp, getSeatDemoPrice } from '../utils/format';
import { saveBookingIdsForUser } from '../utils/storage';

export function MyBookings() {
  const { userId, savedBookingIds } = useBooking();
  const [bookings, setBookings] = useState<BookingOut[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lookupId, setLookupId] = useState<string>('');
  const [lookingUp, setLookingUp] = useState<boolean>(false);

  const fetchSavedBookings = useCallback(async () => {
    if (savedBookingIds.length === 0) {
      setBookings([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const results = await Promise.allSettled(
        savedBookingIds.map((id) => getBooking(id))
      );

      const loaded: BookingOut[] = [];
      let networkOrServerFailure: string | null = null;

      for (const res of results) {
        if (res.status === 'fulfilled') {
          loaded.push(res.value);
        } else {
          const apiErr = normalizeApiError(res.reason);
          if (apiErr.status !== 404 && !networkOrServerFailure) {
            networkOrServerFailure = apiErr.message;
          }
        }
      }

      loaded.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      setBookings(loaded);
      if (loaded.length === 0 && networkOrServerFailure) {
        setError(networkOrServerFailure);
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [savedBookingIds]);

  useEffect(() => {
    void fetchSavedBookings();
  }, [fetchSavedBookings]);

  const handleLookupBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = lookupId.trim();
    if (!trimmed) return;
    setLookingUp(true);
    try {
      const found = await getBooking(trimmed);
      saveBookingIdsForUser(userId, [found.id]);
      setBookings((prev) => {
        if (prev.some((b) => b.id === found.id)) return prev;
        return [found, ...prev];
      });
      setLookupId('');
      toast.success('Booking retrieved from backend and added to your list.');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div className="animate-page-enter mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Showing confirmed tickets for guest session{' '}
            <code className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-xs text-violet-300">
              {userId}
            </code>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchSavedBookings()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh from Server</span>
        </button>
      </div>

      {/* Transparency note + Booking ID lookup */}
      <div className="mt-5 flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#0d0d17] p-4 lg:flex-row lg:items-center">
        <div className="flex items-start gap-2.5 text-xs text-zinc-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
          <span>
            Booking IDs from this browser are saved locally and verified live via{' '}
            <code className="text-zinc-200">GET /bookings/&#123;booking_id&#125;</code>.
          </span>
        </div>

        <form onSubmit={handleLookupBooking} className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Lookup Booking UUID…"
              aria-label="Lookup booking by UUID"
              className="w-full rounded-xl border border-white/10 bg-black/40 py-2 pl-9 pr-3 font-mono text-xs text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={lookingUp || !lookupId.trim()}
            className="rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-45"
          >
            {lookingUp ? 'Finding…' : 'Lookup'}
          </button>
        </form>
      </div>

      {/* Content */}
      <div className="mt-6">
        {loading ? (
          <LoadingState variant="cards" message="Fetching confirmed bookings from PostgreSQL…" />
        ) : error ? (
          <ErrorState
            title="Could not verify your bookings"
            message={error}
            onRetry={fetchSavedBookings}
          />
        ) : bookings.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-[#0d0d17] px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
              <Ticket className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-white">
              No Bookings Yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
              You have no locally saved bookings for this guest session yet. Reserve your seats for{' '}
              <strong className="text-zinc-200">{SAMPLE_CONCERT_METADATA.title}</strong> to see your
              digital passes here.
            </p>
            <Link
              to="/seats"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3 text-sm font-bold text-white transition hover:from-violet-500 hover:to-fuchsia-500"
            >
              <Ticket className="h-4 w-4" />
              <span>Book Tickets</span>
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {bookings.map((booking) => (
              <div
                key={booking.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0d0d17] p-5 transition hover:border-violet-500/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                        {SAMPLE_CONCERT_METADATA.title}
                      </span>
                      <h2 className="mt-1 font-display text-lg font-bold text-white">
                        {booking.seat.section} • Row {booking.seat.row} • Seat #
                        {booking.seat.seat_number}
                      </h2>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      {booking.payment_status}
                    </span>
                  </div>

                  <dl className="mt-4 space-y-2 rounded-xl border border-white/5 bg-black/30 p-3 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-zinc-500">Booking ID</dt>
                      <dd className="truncate font-mono text-zinc-200">{booking.id}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-zinc-500">Hold ID</dt>
                      <dd className="truncate font-mono text-zinc-400">{booking.hold_id}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-zinc-500">Booked On</dt>
                      <dd className="text-zinc-300">{formatTimestamp(booking.created_at)}</dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                  <span className="text-zinc-400">
                    Demo Price:{' '}
                    <strong className="font-mono text-white">
                      {formatInr(getSeatDemoPrice(booking.seat.section))}
                    </strong>
                  </span>
                  <Link
                    to={`/confirmation?bookings=${encodeURIComponent(booking.id)}`}
                    className="font-semibold text-violet-300 hover:text-violet-200"
                  >
                    View Pass →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
