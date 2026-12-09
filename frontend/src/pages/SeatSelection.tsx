import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Clock, Info } from 'lucide-react';
import { BookingSummary } from '../components/BookingSummary';
import { SeatMap } from '../components/SeatMap';
import { useBooking } from '../context/BookingContext';
import { ApiRequestError, getSeats, normalizeApiError } from '../services/api';
import { SeatOut, SectionName } from '../types';
import {
  POLL_INTERVAL_MS,
  ROWS_PER_PAGE,
  SEATS_PER_ROW,
  SECTION_ORDER,
  SHOW_ID,
} from '../utils/constants';
import { formatInr } from '../utils/format';

const PAGE_LIMIT = ROWS_PER_PAGE * SEATS_PER_ROW; // 500 seats per paginated request

function parseSectionParam(raw: string | null): SectionName {
  if (raw && SECTION_ORDER.includes(raw.toUpperCase() as SectionName)) {
    return raw.toUpperCase() as SectionName;
  }
  return 'VIP';
}

export function SeatSelection() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSection = parseSectionParam(searchParams.get('section'));

  const {
    selectedSeats,
    toggleSeat,
    removeSelectedSeat,
    clearSelection,
    reconcileWithFreshSeats,
    holdSubmitting,
    submitHold,
    activeHold,
  } = useBooking();

  const [activeSection, setActiveSection] = useState<SectionName>(initialSection);
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [availableOnly, setAvailableOnly] = useState<boolean>(false);

  const [seats, setSeats] = useState<SeatOut[]>([]);
  const [totalInQuery, setTotalInQuery] = useState<number>(0);
  const [sectionOpenCounts, setSectionOpenCounts] = useState<
    Partial<Record<SectionName, number>>
  >({});

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  const fetchSectionCounts = useCallback(async () => {
    try {
      const results = await Promise.all(
        SECTION_ORDER.map((sec) =>
          getSeats(SHOW_ID, {
            section: sec,
            available_only: true,
            limit: 1,
            offset: 0,
          })
        )
      );
      const next: Partial<Record<SectionName, number>> = {};
      SECTION_ORDER.forEach((sec, idx) => {
        next[sec] = results[idx].total;
      });
      setSectionOpenCounts(next);
    } catch {
      // Background count updates should not block the main seat grid
    }
  }, []);

  const fetchSeatsPage = useCallback(
    async (opts: { silent?: boolean } = {}) => {
      const seq = ++requestSeqRef.current;
      if (opts.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await getSeats(SHOW_ID, {
          section: activeSection,
          available_only: availableOnly,
          limit: PAGE_LIMIT,
          offset: pageIndex * PAGE_LIMIT,
        });

        if (seq !== requestSeqRef.current) return;

        setSeats(res.seats);
        setTotalInQuery(res.total);
        setLastSyncedAt(new Date());
        setError(null);
        reconcileWithFreshSeats(res.seats);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        const apiErr = normalizeApiError(err);
        if (!opts.silent) {
          setError(apiErr.message);
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [activeSection, availableOnly, pageIndex, reconcileWithFreshSeats]
  );

  // Fetch when section, page, or filter changes
  useEffect(() => {
    void fetchSeatsPage({ silent: false });
  }, [fetchSeatsPage]);

  // Fetch section open counts on mount & every poll cycle
  useEffect(() => {
    void fetchSectionCounts();
  }, [fetchSectionCounts]);

  // Periodic ~5 second live refresh while seat selection page is open
  useEffect(() => {
    const id = window.setInterval(() => {
      void fetchSeatsPage({ silent: true });
      void fetchSectionCounts();
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(id);
  }, [fetchSeatsPage, fetchSectionCounts]);

  const handleSectionChange = (section: SectionName) => {
    setActiveSection(section);
    setPageIndex(0);
    setSearchParams({ section });
  };

  const handleToggleAvailableOnly = (nextVal: boolean) => {
    setAvailableOnly(nextVal);
    setPageIndex(0);
  };

  const handleContinueHold = async () => {
    setConflictMessage(null);
    try {
      const hold = await submitHold();
      if (hold) {
        navigate('/checkout');
      }
    } catch (err) {
      const apiErr = err instanceof ApiRequestError ? err : normalizeApiError(err);
      if (apiErr.status === 409) {
        // Refresh current page + section counts AND revalidate all remaining selected seats against backend
        const [, , ...revalidationPages] = await Promise.all([
          fetchSeatsPage({ silent: false }),
          fetchSectionCounts(),
          ...Array.from(
            new Map(
              selectedSeats
                .filter((s) => !apiErr.seatIds?.includes(s.id))
                .map((s) => [`${s.section}-${s.row}`, { section: s.section, row: s.row }])
            ).values()
          ).map(({ section, row }) =>
            getSeats(SHOW_ID, {
              section,
              available_only: false,
              limit: SEATS_PER_ROW,
              offset: (row - 1) * SEATS_PER_ROW,
            })
          ),
        ]);
        const revalidatedSeats = revalidationPages.flatMap((p) => p.seats);
        if (revalidatedSeats.length > 0) {
          reconcileWithFreshSeats(revalidatedSeats);
        }
        const takenText =
          apiErr.seatIds && apiErr.seatIds.length > 0
            ? ` (Seat ID${apiErr.seatIds.length > 1 ? 's' : ''}: ${apiErr.seatIds.join(', ')})`
            : '';
        setConflictMessage(
          `One or more of your chosen seats were just reserved by another fan${takenText}. We refreshed live availability and revalidated your remaining selections.`
        );
      } else {
        setConflictMessage(apiErr.message);
      }
    }
  };

  const selectedSeatIds = useMemo(
    () => new Set(selectedSeats.map((s) => s.id)),
    [selectedSeats]
  );

  const mobileSubtotal = useMemo(
    () =>
      selectedSeats.reduce((sum, s) => {
        const prices: Record<string, number> = {
          VIP: 5000,
          GOLD: 3000,
          SILVER: 2000,
          GENERAL: 999,
        };
        return sum + (prices[s.section] ?? 999);
      }, 0),
    [selectedSeats]
  );

  return (
    <div className="animate-page-enter mx-auto max-w-7xl px-4 py-8 pb-28 sm:px-6 lg:px-8 lg:pb-12">
      {/* Top Breadcrumb & Title */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Concert Overview
          </Link>
          <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
            Select Your Seats — Live in Concert 2027
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
            <Info className="h-3.5 w-3.5 text-violet-400" />
            Live inventory refreshes automatically every 5 seconds. Paginated at 500 seats per request.
          </p>
        </div>

        {activeHold?.status === 'ACTIVE' && (
          <Link
            to="/checkout"
            className="inline-flex items-center gap-2 self-start rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
          >
            <Clock className="h-4 w-4 text-amber-300" />
            <span>You have an active hold ({activeHold.seats.length} seats) → Go to Checkout</span>
          </Link>
        )}
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-8 xl:col-span-9">
          <SeatMap
            activeSection={activeSection}
            onSectionChange={handleSectionChange}
            sectionAvailableCounts={sectionOpenCounts}
            seats={seats}
            totalInQuery={totalInQuery}
            pageIndex={pageIndex}
            pageSize={PAGE_LIMIT}
            onPageChange={setPageIndex}
            availableOnly={availableOnly}
            onToggleAvailableOnly={handleToggleAvailableOnly}
            selectedSeatIds={selectedSeatIds}
            onToggleSeat={toggleSeat}
            loading={loading}
            refreshing={refreshing}
            error={error}
            onRetry={() => {
              void fetchSeatsPage({ silent: false });
              void fetchSectionCounts();
            }}
            lastSyncedAt={lastSyncedAt}
          />
        </div>

        <div className="lg:col-span-4 xl:col-span-3">
          <BookingSummary
            selectedSeats={selectedSeats}
            onRemoveSeat={removeSelectedSeat}
            onClearAll={clearSelection}
            onContinue={handleContinueHold}
            submitting={holdSubmitting}
            conflictMessage={conflictMessage}
            onDismissConflict={() => setConflictMessage(null)}
          />
        </div>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      {selectedSeats.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-[#0e0e18]/95 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white">
                {selectedSeats.length} seat{selectedSeats.length === 1 ? '' : 's'} selected
              </p>
              <p className="font-mono text-xs text-violet-300">
                {formatInr(mobileSubtotal)} (demo)
              </p>
            </div>
            <button
              type="button"
              disabled={holdSubmitting}
              onClick={handleContinueHold}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg disabled:opacity-50"
            >
              {holdSubmitting ? 'Reserving…' : 'Hold & Continue'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
