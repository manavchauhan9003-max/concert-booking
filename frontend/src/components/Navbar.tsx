import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Check,
  Clock,
  Compass,
  Copy,
  Menu,
  RefreshCw,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { useBooking } from '../context/BookingContext';
import { useCountdown } from '../hooks/useCountdown';
import { formatCountdown } from '../utils/format';

export function Navbar() {
  const { userId, switchGuestSession, activeHold, savedBookingIds } = useBooking();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const location = useLocation();

  const hasActiveHold = activeHold?.status === 'ACTIVE';
  const { secondsRemaining, isExpired } = useCountdown(
    hasActiveHold ? activeHold.expires_at : null,
    hasActiveHold
  );

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(userId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-violet-600/20 text-violet-200 border border-violet-500/30'
        : 'text-zinc-300 hover:bg-white/5 hover:text-white border border-transparent'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07070b]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link
          to="/"
          className="group flex items-center gap-2.5 focus:outline-none"
          onClick={() => setMobileOpen(false)}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-lg shadow-violet-600/30 transition-transform group-hover:scale-105">
            <Ticket className="h-5 w-5 text-white" />
          </div>
          <div className="flex flex-col">
            <span className="font-display text-lg font-bold tracking-wider text-white">
              CONCERTLY
            </span>
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.2em] text-violet-300/80 sm:block">
              Live Access
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1.5 md:flex" aria-label="Main navigation">
          <NavLink to="/" end className={navLinkClass}>
            <Compass className="h-4 w-4" />
            Explore
          </NavLink>
          <NavLink to="/seats" className={navLinkClass}>
            <Ticket className="h-4 w-4" />
            Select Seats
          </NavLink>
          <NavLink to="/bookings" className={navLinkClass}>
            <span>My Bookings</span>
            {savedBookingIds.length > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-violet-600 px-1.5 text-[11px] font-semibold text-white">
                {savedBookingIds.length}
              </span>
            )}
          </NavLink>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          {hasActiveHold && !isExpired && location.pathname !== '/checkout' && (
            <Link
              to="/checkout"
              className="hidden items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 sm:inline-flex"
            >
              <Clock className="h-3.5 w-3.5 animate-pulse text-amber-300" />
              <span>Hold Active</span>
              <span className="font-mono text-amber-100">
                {formatCountdown(secondsRemaining)}
              </span>
            </Link>
          )}

          {/* Guest Identity Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen((v) => !v)}
              aria-expanded={profileOpen}
              aria-label="Guest identity details"
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-violet-500/40 hover:bg-white/10"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600/30 text-violet-300">
                <User className="h-3.5 w-3.5" />
              </span>
              <span className="hidden max-w-[110px] truncate font-mono sm:inline">
                {userId}
              </span>
              <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-300">
                Guest
              </span>
            </button>

            {profileOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setProfileOpen(false)}
                />
                <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-white/10 bg-[#11111c] p-4 shadow-2xl shadow-black/70">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                        Demonstration Guest ID
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        No password login required. Saved locally in this browser for holds & bookings.
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2">
                    <code className="truncate font-mono text-xs text-zinc-200">
                      {userId}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyId}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white"
                      title="Copy guest ID"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={hasActiveHold && !isExpired}
                    onClick={() => {
                      switchGuestSession();
                      setProfileOpen(false);
                    }}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Switch to New Guest Identity
                  </button>
                  {hasActiveHold && !isExpired && (
                    <p className="mt-1.5 text-[11px] text-amber-300/80">
                      Complete or cancel your active hold before switching guest identity.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-300 hover:bg-white/10 hover:text-white md:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#0c0c14] px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1.5" aria-label="Mobile navigation">
            <NavLink
              to="/"
              end
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <Compass className="h-4 w-4" />
              Explore
            </NavLink>
            <NavLink
              to="/seats"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <Ticket className="h-4 w-4" />
              Select Seats
            </NavLink>
            <NavLink
              to="/bookings"
              className={navLinkClass}
              onClick={() => setMobileOpen(false)}
            >
              <span>My Bookings</span>
              {savedBookingIds.length > 0 && (
                <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-violet-600 px-1.5 text-[11px] font-semibold text-white">
                  {savedBookingIds.length}
                </span>
              )}
            </NavLink>
            {hasActiveHold && !isExpired && (
              <Link
                to="/checkout"
                onClick={() => setMobileOpen(false)}
                className="mt-2 flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-sm font-semibold text-amber-200"
              >
                <span className="flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  Resume Active Checkout
                </span>
                <span className="font-mono">{formatCountdown(secondsRemaining)}</span>
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
