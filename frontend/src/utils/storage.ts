import { ActiveHoldSession, SeatOut } from '../types';

const GUEST_USER_KEY = 'concertly_guest_user_id';
const SELECTED_SEATS_KEY = 'concertly_selected_seats';
const ACTIVE_HOLD_KEY = 'concertly_active_hold';
const BOOKING_IDS_KEY = 'concertly_booking_ids_by_user';

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getOrCreateGuestUserId(): string {
  try {
    const existing = localStorage.getItem(GUEST_USER_KEY);
    if (existing && existing.trim().length > 0 && existing.length <= 64) {
      return existing;
    }
    const created = `guest-${generateUuid()}`;
    localStorage.setItem(GUEST_USER_KEY, created);
    return created;
  } catch {
    return `guest-${generateUuid()}`;
  }
}

export function resetGuestUserId(): string {
  const created = `guest-${generateUuid()}`;
  try {
    localStorage.setItem(GUEST_USER_KEY, created);
    localStorage.removeItem(ACTIVE_HOLD_KEY);
    localStorage.removeItem(SELECTED_SEATS_KEY);
  } catch {
    // ignore storage errors
  }
  return created;
}

export function loadSelectedSeats(): SeatOut[] {
  try {
    const raw = localStorage.getItem(SELECTED_SEATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSelectedSeats(seats: SeatOut[]): void {
  try {
    localStorage.setItem(SELECTED_SEATS_KEY, JSON.stringify(seats));
  } catch {
    // ignore storage errors
  }
}

export function clearSelectedSeats(): void {
  try {
    localStorage.removeItem(SELECTED_SEATS_KEY);
  } catch {
    // ignore
  }
}

export function loadActiveHold(): ActiveHoldSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_HOLD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveHoldSession;
    if (!parsed || !parsed.holdId || !parsed.userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveHold(session: ActiveHoldSession): void {
  try {
    localStorage.setItem(ACTIVE_HOLD_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function clearActiveHold(): void {
  try {
    localStorage.removeItem(ACTIVE_HOLD_KEY);
  } catch {
    // ignore
  }
}

/**
 * Returns the persisted idempotency key for a hold payment attempt,
 * or creates and persists a single key for this hold if none exists yet.
 */
export function getOrCreatePaymentIdempotencyKey(holdId: string): string {
  const active = loadActiveHold();
  if (active && active.holdId === holdId && active.idempotencyKey) {
    return active.idempotencyKey;
  }
  const key = `pay-${holdId}-${generateUuid()}`;
  if (active && active.holdId === holdId) {
    saveActiveHold({ ...active, idempotencyKey: key });
  }
  return key;
}

export function loadSavedBookingIds(userId: string): string[] {
  try {
    const raw = localStorage.getItem(BOOKING_IDS_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, string[]>;
    const list = map?.[userId];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveBookingIdsForUser(userId: string, newIds: string[]): void {
  try {
    const raw = localStorage.getItem(BOOKING_IDS_KEY);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const existing = Array.isArray(map[userId]) ? map[userId] : [];
    const merged = Array.from(new Set([...newIds, ...existing]));
    map[userId] = merged;
    localStorage.setItem(BOOKING_IDS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function removeBookingIdForUser(userId: string, bookingId: string): void {
  try {
    const raw = localStorage.getItem(BOOKING_IDS_KEY);
    if (!raw) return;
    const map: Record<string, string[]> = JSON.parse(raw);
    if (!Array.isArray(map[userId])) return;
    map[userId] = map[userId].filter((id) => id !== bookingId);
    localStorage.setItem(BOOKING_IDS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}
