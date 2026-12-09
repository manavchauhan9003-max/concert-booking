import axios, { AxiosError } from 'axios';
import {
  BookingOut,
  HealthOut,
  HoldCreateIn,
  HoldOut,
  NormalizedApiError,
  PaymentOut,
  SeatListOut,
  SectionName,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export class ApiRequestError extends Error implements NormalizedApiError {
  status: number;
  code: string;
  seatIds?: number[];
  isNetworkError: boolean;

  constructor(err: NormalizedApiError) {
    super(err.message);
    this.name = 'ApiRequestError';
    this.status = err.status;
    this.code = err.code;
    this.seatIds = err.seatIds;
    this.isNetworkError = err.isNetworkError;
  }
}

interface FastApiErrorBody {
  detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
  code?: string;
  seat_ids?: number[];
}

export function normalizeApiError(error: unknown): ApiRequestError {
  if (error instanceof ApiRequestError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<FastApiErrorBody>;

    if (!axiosErr.response) {
      return new ApiRequestError({
        status: 0,
        code: 'network_error',
        message:
          'Unable to reach the Concertly booking server. Please ensure the backend API is running and try again.',
        isNetworkError: true,
      });
    }

    const { status, data } = axiosErr.response;
    const code = data?.code || `http_${status}`;
    const seatIds = Array.isArray(data?.seat_ids) ? data.seat_ids : undefined;

    let backendMessage = '';
    if (typeof data?.detail === 'string') {
      backendMessage = data.detail;
    } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
      backendMessage = data.detail
        .map((item) => item.msg || 'Invalid request field')
        .join('; ');
    }

    let friendlyMessage = backendMessage;
    switch (status) {
      case 400:
        friendlyMessage = backendMessage || 'The request could not be processed. Please verify your selection.';
        break;
      case 401:
      case 403:
        friendlyMessage =
          code === 'not_hold_owner'
            ? 'This seat hold belongs to a different guest session.'
            : backendMessage || 'You are not authorized to perform this action.';
        break;
      case 402:
        friendlyMessage = backendMessage || 'Simulated payment was declined. No seats were booked.';
        break;
      case 404:
        friendlyMessage = backendMessage || 'The requested show, hold, or booking could not be found.';
        break;
      case 409:
        if (code === 'seats_unavailable') {
          friendlyMessage =
            'One or more selected seats were just taken by another fan. Availability has been refreshed.';
        } else if (code === 'hold_expired') {
          friendlyMessage = 'Your 5-minute seat hold has expired and the seats have been released.';
        } else if (code === 'hold_not_active') {
          friendlyMessage = backendMessage || 'This hold is no longer active.';
        } else if (code === 'idempotency_conflict') {
          friendlyMessage = 'A payment key conflict occurred. Please start a fresh payment attempt.';
        } else {
          friendlyMessage = backendMessage || 'Booking conflict detected. Please refresh and try again.';
        }
        break;
      case 422:
        friendlyMessage = backendMessage || 'Invalid request parameters provided.';
        break;
      case 500:
      case 502:
      case 503:
        friendlyMessage =
          'The booking service encountered a temporary error. Please retry in a moment.';
        break;
      default:
        friendlyMessage = backendMessage || 'An unexpected error occurred.';
    }

    return new ApiRequestError({
      status,
      code,
      message: friendlyMessage,
      seatIds,
      isNetworkError: false,
    });
  }

  return new ApiRequestError({
    status: 0,
    code: 'unknown_error',
    message: 'An unexpected client error occurred. Please try again.',
    isNetworkError: false,
  });
}

export async function checkHealth(): Promise<HealthOut> {
  try {
    const res = await apiClient.get<HealthOut>('/health');
    return res.data;
  } catch (err) {
    throw normalizeApiError(err);
  }
}

export interface GetSeatsParams {
  section?: SectionName | string;
  available_only?: boolean;
  limit?: number;
  offset?: number;
}

export async function getSeats(showId: number, params: GetSeatsParams = {}): Promise<SeatListOut> {
  try {
    const res = await apiClient.get<SeatListOut>(`/shows/${showId}/seats`, {
      params: {
        ...(params.section ? { section: params.section } : {}),
        ...(params.available_only !== undefined ? { available_only: params.available_only } : {}),
        limit: params.limit ?? 500,
        offset: params.offset ?? 0,
      },
    });
    return res.data;
  } catch (err) {
    throw normalizeApiError(err);
  }
}

export async function createHold(showId: number, payload: HoldCreateIn): Promise<HoldOut> {
  try {
    const res = await apiClient.post<HoldOut>(`/shows/${showId}/holds`, payload);
    return res.data;
  } catch (err) {
    throw normalizeApiError(err);
  }
}

export async function getHold(holdId: string): Promise<HoldOut> {
  try {
    const res = await apiClient.get<HoldOut>(`/holds/${holdId}`);
    return res.data;
  } catch (err) {
    throw normalizeApiError(err);
  }
}

export async function payForHold(
  holdId: string,
  userId: string,
  idempotencyKey: string
): Promise<PaymentOut> {
  try {
    const res = await apiClient.post<PaymentOut>(
      `/holds/${holdId}/pay`,
      { user_id: userId },
      {
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      }
    );
    return res.data;
  } catch (err) {
    throw normalizeApiError(err);
  }
}

export async function cancelHold(holdId: string, userId: string): Promise<HoldOut> {
  try {
    const res = await apiClient.post<HoldOut>(`/holds/${holdId}/cancel`, {
      user_id: userId,
    });
    return res.data;
  } catch (err) {
    throw normalizeApiError(err);
  }
}

export async function getBooking(bookingId: string): Promise<BookingOut> {
  try {
    const res = await apiClient.get<BookingOut>(`/bookings/${bookingId}`);
    return res.data;
  } catch (err) {
    throw normalizeApiError(err);
  }
}
