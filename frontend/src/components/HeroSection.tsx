import { ArrowRight, Calendar, Clock, MapPin, Sparkles, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SAMPLE_CONCERT_METADATA } from '../utils/constants';

interface HeroSectionProps {
  availableSeatsCount: number | null;
  totalSeatsCount: number | null;
  loadingAvailability: boolean;
  hasActiveHold: boolean;
}

export function HeroSection({
  availableSeatsCount,
  totalSeatsCount,
  loadingAvailability,
  hasActiveHold,
}: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden border-b border-white/10">
      {/* Background Hero Photography */}
      <div className="absolute inset-0">
        <img
          src="/images/concert-hero.jpg"
          alt="Live in Concert 2027 stadium stage illuminated by electric violet lasers"
          className="h-full w-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07070b] via-[#07070b]/75 to-[#07070b]/40" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07070b] via-[#07070b]/70 to-transparent" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20 lg:px-8">
        <div className="max-w-3xl">
          {/* Eyebrow & Live Status */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/40 bg-violet-600/20 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-violet-200 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              {SAMPLE_CONCERT_METADATA.subtitle}
            </span>

            {loadingAvailability ? (
              <span className="inline-flex h-6 w-40 animate-pulse rounded-full bg-white/10" />
            ) : availableSeatsCount !== null ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                {availableSeatsCount.toLocaleString('en-IN')} /{' '}
                {(totalSeatsCount ?? 50000).toLocaleString('en-IN')} Live Seats Open
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200 backdrop-blur-md">
                Availability Syncing
              </span>
            )}
          </div>

          <p className="mt-5 text-sm font-semibold uppercase tracking-[0.22em] text-violet-300">
            {SAMPLE_CONCERT_METADATA.artist}
          </p>

          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">
            {SAMPLE_CONCERT_METADATA.title}
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
            {SAMPLE_CONCERT_METADATA.description}
          </p>

          {/* Clearly labelled sample event metadata */}
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/45 p-3.5 backdrop-blur-md">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
                <Calendar className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Event Date
                  </span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                    Sample Schedule
                  </span>
                </div>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  {SAMPLE_CONCERT_METADATA.sampleDate}
                </p>
                <p className="text-xs text-zinc-400">
                  {SAMPLE_CONCERT_METADATA.sampleDoorsOpen}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-black/45 p-3.5 backdrop-blur-md">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-300">
                <MapPin className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Stadium Venue
                  </span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                    Sample Venue
                  </span>
                </div>
                <p className="mt-0.5 text-sm font-semibold text-white">
                  {SAMPLE_CONCERT_METADATA.sampleVenue}
                </p>
                <p className="text-xs text-zinc-400">
                  {SAMPLE_CONCERT_METADATA.sampleCity}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              to="/seats"
              className="group inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-7 py-4 text-base font-bold text-white shadow-xl shadow-violet-600/30 transition hover:from-violet-500 hover:to-fuchsia-500 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-2 focus:ring-offset-[#07070b]"
            >
              <Ticket className="h-5 w-5" />
              <span>Book Tickets</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>

            {hasActiveHold && (
              <Link
                to="/checkout"
                className="inline-flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/15 px-5 py-4 text-sm font-semibold text-amber-200 backdrop-blur-md transition hover:bg-amber-500/25"
              >
                <Clock className="h-4 w-4" />
                Resume Active Hold
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
