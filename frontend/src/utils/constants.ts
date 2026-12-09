import { SectionName } from '../types';

export const SHOW_ID = 1;
export const MAX_SEATS_PER_HOLD = 10;
export const SEATS_PER_ROW = 100;
export const ROWS_PER_PAGE = 5; // 5 rows * 100 seats = 500 seats per paginated request
export const POLL_INTERVAL_MS = 5000;

/**
 * Frontend-only presentation metadata.
 * The backend currently only stores show id & name ("Live in Concert 2027")
 * without event date, venue, artist lineup, or ticket pricing.
 */
export const SAMPLE_CONCERT_METADATA = {
  showId: SHOW_ID,
  title: 'Live in Concert 2027',
  subtitle: 'The Eclipse World Tour — One Night Only',
  artist: 'Aetheria & The Midnight Orchestra',
  sampleDate: 'Saturday, November 14, 2027 • 7:30 PM IST',
  sampleDoorsOpen: 'Doors Open 5:30 PM IST',
  sampleVenue: 'DY Patil Stadium, Navi Mumbai',
  sampleCity: 'Mumbai Metropolitan Region, India',
  description:
    'Experience an unforgettable 360-degree stadium production featuring spatial arena acoustics, synchronized laser choreography, and a 50,000-seat tiered amphitheater. Every seat is reserved in real time with atomic PostgreSQL row-level locking.',
  highlights: [
    '50,000-Capacity Stadium Production',
    '5-Minute Instant Seat Hold Guarantee',
    'Up to 10 Seats Per Transaction',
  ],
  isSampleMetadata: true,
} as const;

export interface SectionConfig {
  name: SectionName;
  label: string;
  tagline: string;
  totalRows: number;
  seatsPerRow: number;
  totalSeats: number;
  demoPriceInr: number;
  accentColor: string;
  badgeClass: string;
  perks: string[];
}

/**
 * Section counts match backend app/seed.py exactly.
 * Prices are frontend-only demonstration values (backend does not store prices).
 */
export const SECTION_CONFIGS: Record<SectionName, SectionConfig> = {
  VIP: {
    name: 'VIP',
    label: 'VIP Floor',
    tagline: 'Front-row stage proximity & lounge access',
    totalRows: 20,
    seatsPerRow: 100,
    totalSeats: 2000,
    demoPriceInr: 5000,
    accentColor: '#a855f7',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    perks: ['Closest to main stage', 'Dedicated VIP entry gate', 'Acoustic sweet-spot zone'],
  },
  GOLD: {
    name: 'GOLD',
    label: 'Gold Arena',
    tagline: 'Elevated lower-bowl panoramic sightlines',
    totalRows: 80,
    seatsPerRow: 100,
    totalSeats: 8000,
    demoPriceInr: 3000,
    accentColor: '#eab308',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    perks: ['Direct central stage view', 'Lower-bowl comfort seating', 'Fast-track concourse'],
  },
  SILVER: {
    name: 'SILVER',
    label: 'Silver Tier',
    tagline: 'Mid-bowl stadium sweep & full lightshow view',
    totalRows: 150,
    seatsPerRow: 100,
    totalSeats: 15000,
    demoPriceInr: 2000,
    accentColor: '#94a3b8',
    badgeClass: 'bg-slate-400/15 text-slate-200 border-slate-400/40',
    perks: ['Full 360° laser lightshow view', 'Balanced mid-tier acoustics', 'Wide aisle access'],
  },
  GENERAL: {
    name: 'GENERAL',
    label: 'General Admission',
    tagline: 'Upper stadium gallery with massive crowd energy',
    totalRows: 250,
    seatsPerRow: 100,
    totalSeats: 25000,
    demoPriceInr: 999,
    accentColor: '#38bdf8',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    perks: ['Best value stadium entry', 'Panoramic arena atmosphere', 'Giant LED screen sightlines'],
  },
};

export const SECTION_ORDER: SectionName[] = ['VIP', 'GOLD', 'SILVER', 'GENERAL'];

// Frontend demonstration fee (5% of subtotal) — not persisted on backend
export const DEMO_CONVENIENCE_FEE_RATE = 0.05;
