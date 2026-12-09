import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Layers,
  Lock,
  Music,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { ErrorState } from '../components/ErrorState';
import { HeroSection } from '../components/HeroSection';
import { LoadingState } from '../components/LoadingState';
import { useBooking } from '../context/BookingContext';
import { getSeats, normalizeApiError } from '../services/api';
import { SectionName } from '../types';
import {
  SAMPLE_CONCERT_METADATA,
  SECTION_CONFIGS,
  SECTION_ORDER,
  SHOW_ID,
} from '../utils/constants';
import { formatInr } from '../utils/format';

export function Home() {
  const { activeHold } = useBooking();
  const [availableCount, setAvailableCount] = useState<number | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [sectionOpenCounts, setSectionOpenCounts] = useState<
    Partial<Record<SectionName, number>>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAvailability = async () => {
    setLoading(true);
    setError(null);
    try {
      const [availRes, totalRes, ...sectionRes] = await Promise.all([
        getSeats(SHOW_ID, { available_only: true, limit: 1, offset: 0 }),
        getSeats(SHOW_ID, { available_only: false, limit: 1, offset: 0 }),
        ...SECTION_ORDER.map((section) =>
          getSeats(SHOW_ID, { section, available_only: true, limit: 1, offset: 0 })
        ),
      ]);

      setAvailableCount(availRes.total);
      setTotalCount(totalRes.total);

      const counts: Partial<Record<SectionName, number>> = {};
      SECTION_ORDER.forEach((sec, idx) => {
        counts[sec] = sectionRes[idx]?.total ?? 0;
      });
      setSectionOpenCounts(counts);
    } catch (err) {
      const apiErr = normalizeApiError(err);
      setError(apiErr.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAvailability();
  }, []);

  return (
    <div className="animate-page-enter">
      <HeroSection
        availableSeatsCount={availableCount}
        totalSeatsCount={totalCount}
        loadingAvailability={loading}
        hasActiveHold={activeHold?.status === 'ACTIVE'}
      />

      {/* Ticket Categories Section */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-violet-400">
              <Layers className="h-3.5 w-3.5" />
              Stadium Tiers & Live Inventory
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Choose Your Concert Experience
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              Live seat counts are queried directly from PostgreSQL across all 50,000 arena seats.
              Ticket prices shown below are frontend demonstration values.
            </p>
          </div>
          <Link
            to="/seats"
            className="inline-flex items-center gap-2 text-sm font-semibold text-violet-300 transition hover:text-violet-200"
          >
            <span>Open Interactive Seat Map</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8">
          {loading ? (
            <LoadingState variant="cards" message="Loading live tier availability…" />
          ) : error ? (
            <ErrorState
              title="Could not load live seat inventory"
              message={error}
              onRetry={loadAvailability}
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {SECTION_ORDER.map((sec) => {
                const cfg = SECTION_CONFIGS[sec];
                const open = sectionOpenCounts[sec] ?? 0;
                const openPct = Math.round((open / cfg.totalSeats) * 100);

                return (
                  <div
                    key={sec}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d17] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-violet-500/50 hover:shadow-2xl hover:shadow-violet-900/20"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-bold tracking-wider ${cfg.badgeClass}`}
                        >
                          {cfg.name}
                        </span>
                        <span className="text-xs font-medium text-zinc-400">
                          {cfg.totalRows} Rows
                        </span>
                      </div>

                      <h3 className="mt-4 font-display text-xl font-bold text-white">
                        {cfg.label}
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">{cfg.tagline}</p>

                      <div className="mt-5 flex items-baseline gap-1.5">
                        <span className="font-display text-3xl font-bold text-white">
                          {formatInr(cfg.demoPriceInr)}
                        </span>
                        <span className="text-xs text-zinc-500">/ seat (demo)</span>
                      </div>

                      {/* Availability Bar */}
                      <div className="mt-4 rounded-xl border border-white/5 bg-black/35 p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-400">Available now</span>
                          <span className="font-mono font-semibold text-emerald-300">
                            {open.toLocaleString('en-IN')} / {cfg.totalSeats.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-400"
                            style={{ width: `${openPct}%` }}
                          />
                        </div>
                      </div>

                      <ul className="mt-4 space-y-2">
                        {cfg.perks.map((perk) => (
                          <li
                            key={perk}
                            className="flex items-center gap-2 text-xs text-zinc-300"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                            <span>{perk}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      to={`/seats?section=${sec}`}
                      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-violet-500/35 bg-violet-600/15 px-4 py-2.5 text-sm font-semibold text-violet-200 transition group-hover:bg-violet-600 group-hover:text-white"
                    >
                      <Ticket className="h-4 w-4" />
                      <span>Select {cfg.name}</span>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Architecture / Trust Highlights */}
      <section className="border-t border-white/10 bg-[#0a0a12] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-[#0f0f1a] p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-white">
                5-Minute Seat Hold Lock
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                When you continue to checkout, PostgreSQL row-level locking reserves your
                selected seats atomically (all or none) for 5 minutes.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0f0f1a] p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-fuchsia-500/15 text-fuchsia-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-white">
                Idempotent Simulated Pay
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Checkout generates a unique <code className="text-zinc-200">Idempotency-Key</code>{' '}
                per payment attempt so safe retries never create duplicate bookings.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0f0f1a] p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <Database className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-white">
                Real-Time Database Truth
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {SAMPLE_CONCERT_METADATA.highlights.join(' • ')}. Event date, venue, and pricing
                are frontend sample presentation details.
              </p>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-violet-500/25 bg-gradient-to-r from-violet-950/50 via-[#121224] to-fuchsia-950/40 p-6 sm:flex-row">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-600/25 text-violet-300">
                <Music className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Ready to claim your spot in the arena?
                </h3>
                <p className="text-sm text-zinc-300">
                  Browse rows across VIP, Gold, Silver, and General sections with live 5s updates.
                </p>
              </div>
            </div>
            <Link
              to="/seats"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-violet-100"
            >
              <Sparkles className="h-4 w-4 text-violet-600" />
              <span>Explore Seat Map</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
