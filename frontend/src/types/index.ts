export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED';

export type SectionName = 'VIP' | 'GOLD' | 'SILVER' | 'GENERAL';

export type HoldStatus = 'ACTIVE' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED';

export interface SeatRef {
  id: number;
  section: string;
  row: number;
  seat_number: number;
}

export interface SeatOut extends SeatRef {
  status: SeatStatus;
}

export interface SeatListOut {
  show_id: number;
  total: number;
  limit: number;
  offset: number;
  seats: SeatOut[];
}

export interface HoldCreateIn {
  user_id: string;
  seat_ids: number[];
}

export interface UserActionIn {
  user_id: string;
}

export interface HoldOut {
  hold_id: string;
  user_id: string;
  show_id: number;
  status: HoldStatus;
  expires_at: string;
  created_at: string;
  seconds_remaining: number;
  seats: SeatRef[];
}

export interface BookingOut {
  id: string;
  user_id: string;
  hold_id: string;
  seat: SeatRef;
  payment_status: string;
  created_at: string;
}

export interface PaymentOut {
  hold_id: string;
  status: HoldStatus;
  payment: {
    simulated: boolean;
    status: string;
  };
  idempotent_replay: boolean;
  bookings: BookingOut[];
}

export interface HealthOut {
  status: string;
}

export interface ActiveHoldSession {
  holdId: string;
  userId: string;
  showId: number;
  expiresAt: string;
  idempotencyKey: string | null;
}

export interface NormalizedApiError {
  status: number;
  code: string;
  message: string;
  seatIds?: number[];
  isNetworkError: boolean;
}
