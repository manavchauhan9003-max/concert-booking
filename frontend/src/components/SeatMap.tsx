import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { SeatOut, SectionName } from '../types';
import { ROWS_PER_PAGE, SECTION_CONFIGS, SECTION_ORDER } from '../utils/constants';
import { formatInr } from '../utils/format';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';
import { Seat } from './Seat';
import { SeatLegend } from './SeatLegend';

type WingFilter = 'ALL' | 'LEFT' | 'CENTER' | 'RIGHT';

interface SeatMapProps {
  activeSection: SectionName;
  onSectionChange: (section: SectionName) => void;
  sectionAvailableCounts: Partial<Record<SectionName, number>>;
  seats: SeatOut[];
  totalInQuery: number;
  pageIndex: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  availableOnly: boolean;
  onToggleAvailableOnly: (value: boolean) => void;
  selectedSeatIds: Set<number>;
  onToggleSeat: (seat: SeatOut) => void;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRetry: () => void;
  lastSyncedAt: Date | null;
}

export function SeatMap({
  activeSection,
  onSectionChange,
  sectionAvailableCounts,
  seats,
  totalInQuery,
  pageIndex,
  pageSize,
  onPageChange,
  availableOnly,
  onToggleAvailableOnly,
  selectedSeatIds,
  onToggleSeat,
  loading,
  refreshing,
  error,
  onRetry,
  lastSyncedAt,
}: SeatMapProps) {
  const [wing, setWing] = useState<WingFilter>('ALL');
  const [rowJumpInput, setRowJumpInput] = useState('');

  const sectionCfg = SECTION_CONFIGS[activeSection];
  const totalPages = Math.max(1, Math.ceil(totalInQuery / pageSize));

  const groupedByRow = useMemo(() => {
    const map = new Map<number, SeatOut[]>();
    for (const seat of seats) {
      if (wing === 'LEFT' && seat.seat_number > 35) continue;
      if (wing === 'CENTER' && (seat.seat_number < 36 || seat.seat_number > 70)) continue;
      if (wing === 'RIGHT' && seat.seat_number < 71) continue;

      const arr = map.get(seat.row);
      if (arr) {
        arr.push(seat);
      } else {
        map.set(seat.row, [seat]);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [seats, wing]);

  const handleRowJump = (e: React.FormEvent) => {
    e.preventDefault();
    const targetRow = Number.parseInt(rowJumpInput.trim(), 10);
    if (Number.isNaN(targetRow) || targetRow < 1 || targetRow > sectionCfg.totalRows) {
      return;
    }
    if (availableOnly) {
      onToggleAvailableOnly(false);
    }
    const targetPage = Math.floor((targetRow - 1) / ROWS_PER_PAGE);
    onPageChange(targetPage);
    setRowJumpInput('');
  };

  const firstRowOnPage = groupedByRow.length > 0 ? groupedByRow[0][0] : null;
  const lastRowOnPage =
    groupedByRow.length > 0 ? groupedByRow[groupedByRow.length - 1][0] : null;

  return (
    <div className="space-y-5">
      {/* Section Tabs */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {SECTION_ORDER.map((sec) => {
          const cfg = SECTION_CONFIGS[sec];
          const isActive = activeSection === sec;
          const openCount = sectionAvailableCounts[sec];
          return (
            <button
              key={sec}
              type="button"
              onClick={() => onSectionChange(sec)}
              className={`group relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all ${
                isActive
                  ? 'border-violet-500 bg-violet-600/15 shadow-lg shadow-violet-600/15'
                  : 'border-white/10 bg-[#0d0d17] hover:border-white/20 hover:bg-[#121220]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold tracking-wide text-white">
                  {cfg.name}
                </span>
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-200">
                  {formatInr(cfg.demoPriceInr)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">
                {cfg.totalRows} rows × 100 seats
              </p>
              <p className="mt-2 text-xs font-medium text-emerald-300">
                {openCount !== undefined
                  ? `${openCount.toLocaleString('en-IN')} open`
                  : `${cfg.totalSeats.toLocaleString('en-IN')} capacity`}
              </p>
              {isActive && (
                <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-violet-500 to-fuchsia-500" />
              )}
            </button>
          );
        })}
      </div>

      {/* Controls & Filters Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0d0d17] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {/* Wing Filter for comfortable mobile & desktop viewing */}
          <div
            className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1"
            role="group"
            aria-label="Seat wing filter"
          >
            {(
              [
                { id: 'ALL', label: 'All (1–100)' },
                { id: 'LEFT', label: 'Left (1–35)' },
                { id: 'CENTER', label: 'Center (36–70)' },
                { id: 'RIGHT', label: 'Right (71–100)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setWing(opt.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  wing === opt.id
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onToggleAvailableOnly(!availableOnly)}
            aria-pressed={availableOnly}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              availableOnly
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>Available Only</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Row Jump */}
          <form onSubmit={handleRowJump} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="number"
                min={1}
                max={sectionCfg.totalRows}
                value={rowJumpInput}
                onChange={(e) => setRowJumpInput(e.target.value)}
                placeholder={`Row 1–${sectionCfg.totalRows}`}
                aria-label={`Jump to row in ${sectionCfg.name}`}
                className="w-32 rounded-xl border border-white/10 bg-black/40 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
            >
              Go
            </button>
          </form>

          {/* Sync Status & Refresh */}
          <button
            type="button"
            onClick={onRetry}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
            title="Refresh live seat availability from server"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-violet-400' : ''}`} />
            <span>
              {lastSyncedAt
                ? `Live • ${lastSyncedAt.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}`
                : 'Refresh'}
            </span>
          </button>
        </div>
      </div>

      {/* Legend */}
      <SeatLegend />

      {/* Arena Stage + Seat Grid */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0b13]">
        {/* Visual Stage / Screen */}
        <div className="relative border-b border-white/10 bg-gradient-to-b from-violet-950/40 via-[#0e0e1b] to-[#0b0b13] px-4 py-6 text-center">
          <div className="mx-auto max-w-2xl">
            <div className="mx-auto h-2 w-3/4 rounded-full bg-gradient-to-r from-transparent via-violet-400 to-transparent shadow-[0_0_24px_rgba(168,85,247,0.9)]" />
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-1 text-xs font-bold uppercase tracking-[0.25em] text-violet-200">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              Main Stage — {sectionCfg.label} View
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-400">
              {firstRowOnPage && lastRowOnPage
                ? `Viewing Rows ${firstRowOnPage}–${lastRowOnPage} • ${sectionCfg.tagline}`
                : sectionCfg.tagline}
            </p>
          </div>
        </div>

        {/* Seat Matrix Body */}
        <div className="p-4 sm:p-5">
          {loading ? (
            <LoadingState
              variant="seats"
              message={`Fetching ${sectionCfg.name} seats from PostgreSQL…`}
            />
          ) : error ? (
            <ErrorState message={error} onRetry={onRetry} />
          ) : groupedByRow.length === 0 ? (
            <div className="py-12 text-center">
              <p className="font-display text-base font-semibold text-white">
                No seats match this filter
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                {availableOnly
                  ? 'All seats in this page/section may currently be held or booked. Try disabling "Available Only" or switching sections.'
                  : 'Try selecting a different page or wing.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div className="inline-flex min-w-full flex-col gap-2.5">
                {groupedByRow.map(([rowNumber, rowSeats]) => (
                  <div
                    key={rowNumber}
                    className="flex items-center gap-3"
                  >
                    {/* Sticky Row Label */}
                    <div className="sticky left-0 z-20 flex h-8 w-16 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#131321]/95 font-mono text-[11px] font-semibold text-zinc-300 backdrop-blur-sm">
                      ROW {rowNumber}
                    </div>

                    {/* Row Seats */}
                    <div className="flex items-center gap-1">
                      {rowSeats.map((seat, idx) => {
                        // Subtle aisle gaps at seat 25, 50, 75 when viewing ALL seats
                        const needsAisle =
                          wing === 'ALL' &&
                          idx > 0 &&
                          (seat.seat_number === 26 ||
                            seat.seat_number === 51 ||
                            seat.seat_number === 76);
                        return (
                          <div
                            key={seat.id}
                            className={`flex items-center ${needsAisle ? 'ml-3' : ''}`}
                          >
                            <Seat
                              seat={seat}
                              isSelected={selectedSeatIds.has(seat.id)}
                              onToggle={onToggleSeat}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 bg-[#0e0e18] px-4 py-3 sm:flex-row">
          <div className="text-xs text-zinc-400">
            Page{' '}
            <span className="font-semibold text-white">{pageIndex + 1}</span> of{' '}
            <span className="font-semibold text-white">{totalPages}</span>
            <span className="mx-2 text-zinc-600">•</span>
            <span>
              {totalInQuery.toLocaleString('en-IN')} seat
              {totalInQuery === 1 ? '' : 's'} in {sectionCfg.name}
              {availableOnly ? ' (available)' : ''}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pageIndex <= 0 || loading}
              onClick={() => onPageChange(pageIndex - 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev {ROWS_PER_PAGE} Rows
            </button>
            <button
              type="button"
              disabled={pageIndex + 1 >= totalPages || loading}
              onClick={() => onPageChange(pageIndex + 1)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next {ROWS_PER_PAGE} Rows
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
