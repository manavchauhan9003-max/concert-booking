import { SeatRef, SectionName } from '../types';
import { DEMO_CONVENIENCE_FEE_RATE, SECTION_CONFIGS } from './constants';

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getSeatDemoPrice(section: string): number {
  const key = section.toUpperCase() as SectionName;
  return SECTION_CONFIGS[key]?.demoPriceInr ?? 999;
}

export function calculateDemoPricing(seats: Pick<SeatRef, 'section'>[]) {
  const subtotal = seats.reduce((sum, s) => sum + getSeatDemoPrice(s.section), 0);
  const convenienceFee = Math.round(subtotal * DEMO_CONVENIENCE_FEE_RATE);
  const total = subtotal + convenienceFee;
  return { subtotal, convenienceFee, total };
}

export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimestamp(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function computeSecondsRemaining(expiresAtIso: string): number {
  const expiryMs = new Date(expiresAtIso).getTime();
  if (Number.isNaN(expiryMs)) return 0;
  return Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
}
