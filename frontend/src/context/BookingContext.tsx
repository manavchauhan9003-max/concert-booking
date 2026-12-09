import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  cancelHold,
  createHold,
  getHold,
  normalizeApiError,
  payForHold,
} from '../services/api';
import { BookingOut, HoldOut, PaymentOut, SeatOut } from '../types';
import { MAX_SEATS_PER_HOLD, SHOW_ID } from '../utils/constants';
import {
  clearActiveHold,
  clearSelectedSeats,
  getOrCreateGuestUserId,
  getOrCreatePaymentIdempotencyKey,
  loadActiveHold,
  loadSavedBookingIds,
  loadSelectedSeats,
  resetGuestUserId,
  saveActiveHold,
  saveBookingIdsForUser,
  saveSelectedSeats,
} from '../utils/storage';

interface BookingContextValue {
  userId: string;
  switchGuestSession: () => void;
  selectedSeats: SeatOut[];
  toggleSeat: (seat: SeatOut) => void;
  removeSelectedSeat: (seatId: number) => void;
  clearSelection: () => void;
  reconcileWithFreshSeats: (freshSeats: SeatOut[]) => SeatOut[];
  activeHold: HoldOut | null;
  hydratingHold: boolean;
  refreshActiveHold: (holdId?: string) => Promise<HoldOut | null>;
  holdSubmitting: boolean;
  submitHold: () => Promise<HoldOut | null>;
  paymentSubmitting: boolean;
  submitPayment: (holdId: string) => Promise<PaymentOut | null>;
  cancelSubmitting: boolean;
  submitCancel: (holdId: string) => Promise<boolean>;
  dismissActiveHold: () => void;
  savedBookingIds: string[];
  lastConfirmedBookings: BookingOut[];
  setLastConfirmedBookings: (bookings: BookingOut[]) => void;
}

const BookingContext = createContext<BookingContextValue | undefined>(undefined);

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string>(() => getOrCreateGuestUserId());
  const [selectedSeats, setSelectedSeats] = useState<SeatOut[]>(() => loadSelectedSeats());
  const [activeHold, setActiveHold] = useState<HoldOut | null>(null);
  const [hydratingHold, setHydratingHold] = useState<boolean>(true);
  const [holdSubmitting, setHoldSubmitting] = useState<boolean>(false);
  const [paymentSubmitting, setPaymentSubmitting] = useState<boolean>(false);
  const [cancelSubmitting, setCancelSubmitting] = useState<boolean>(false);
  const [savedBookingIds, setSavedBookingIds] = useState<string[]>(() =>
    loadSavedBookingIds(getOrCreateGuestUserId())
  );
  const [lastConfirmedBookings, setLastConfirmedBookings] = useState<BookingOut[]>([]);
  const selectedSeatsRef = useRef<SeatOut[]>(selectedSeats);

  useEffect(() => {
    selectedSeatsRef.current = selectedSeats;
    saveSelectedSeats(selectedSeats);
  }, [selectedSeats]);

  const refreshActiveHold = useCallback(async (explicitHoldId?: string): Promise<HoldOut | null> => {
    const session = loadActiveHold();
    const targetId = explicitHoldId ?? session?.holdId;
    if (!targetId) {
      setActiveHold(null);
      setHydratingHold(false);
      return null;
    }

    try {
      const hold = await getHold(targetId);
      if (hold.status === 'ACTIVE') {
        setActiveHold(hold);
        saveActiveHold({
          holdId: hold.hold_id,
          userId: hold.user_id,
          showId: hold.show_id,
          expiresAt: hold.expires_at,
          idempotencyKey: session?.holdId === hold.hold_id ? session.idempotencyKey : null,
        });
      } else {
        setActiveHold(hold);
        if (hold.status === 'CONFIRMED' || hold.status === 'CANCELLED') {
          clearActiveHold();
        }
      }
      return hold;
    } catch (err) {
      const apiErr = normalizeApiError(err);
      if (apiErr.status === 404) {
        clearActiveHold();
        setActiveHold(null);
      }
      return null;
    } finally {
      setHydratingHold(false);
    }
  }, []);

  useEffect(() => {
    void refreshActiveHold();
  }, [refreshActiveHold]);

  const switchGuestSession = useCallback(() => {
    const nextId = resetGuestUserId();
    setUserId(nextId);
    setSelectedSeats([]);
    setActiveHold(null);
    setSavedBookingIds(loadSavedBookingIds(nextId));
    toast.info(`Switched to new guest session (${nextId.slice(0, 14)}…)`);
  }, []);

  const toggleSeat = useCallback((seat: SeatOut) => {
    if (seat.status !== 'AVAILABLE') {
      toast.error(
        `Seat ${seat.section} Row ${seat.row} #${seat.seat_number} is currently ${seat.status.toLowerCase()}.`
      );
      return;
    }

    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      if (exists) {
        return prev.filter((s) => s.id !== seat.id);
      }
      if (prev.length >= MAX_SEATS_PER_HOLD) {
        toast.warning(`Maximum ${MAX_SEATS_PER_HOLD} seats allowed per booking.`);
        return prev;
      }
      return [...prev, seat];
    });
  }, []);

  const removeSelectedSeat = useCallback((seatId: number) => {
    setSelectedSeats((prev) => prev.filter((s) => s.id !== seatId));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedSeats([]);
    clearSelectedSeats();
  }, []);

  const reconcileWithFreshSeats = useCallback((freshSeats: SeatOut[]): SeatOut[] => {
    const freshMap = new Map(freshSeats.map((s) => [s.id, s]));
    const current = selectedSeatsRef.current;
    let removedCount = 0;
    const next: SeatOut[] = [];

    for (const s of current) {
      const fresh = freshMap.get(s.id);
      if (!fresh) {
        next.push(s);
      } else if (fresh.status === 'AVAILABLE') {
        next.push(s);
      } else {
        removedCount += 1;
      }
    }

    if (removedCount > 0) {
      setSelectedSeats(next);
      toast.warning(
        `${removedCount} selected seat${removedCount > 1 ? 's were' : ' was'} just taken and removed from your selection.`
      );
    }

    return next;
  }, []);

  const submitHold = useCallback(async (): Promise<HoldOut | null> => {
    if (holdSubmitting) return null;
    if (selectedSeats.length === 0) {
      toast.error('Select at least one available seat to continue.');
      return null;
    }

    setHoldSubmitting(true);
    try {
      const hold = await createHold(SHOW_ID, {
        user_id: userId,
        seat_ids: selectedSeats.map((s) => s.id),
      });
      saveActiveHold({
        holdId: hold.hold_id,
        userId: hold.user_id,
        showId: hold.show_id,
        expiresAt: hold.expires_at,
        idempotencyKey: null,
      });
      setActiveHold(hold);
      clearSelectedSeats();
      setSelectedSeats([]);
      toast.success(
        `Held ${hold.seats.length} seat${hold.seats.length > 1 ? 's' : ''} for 5 minutes!`
      );
      return hold;
    } catch (err) {
      const apiErr = normalizeApiError(err);
      if (apiErr.status === 409 && apiErr.seatIds && apiErr.seatIds.length > 0) {
        const takenSet = new Set(apiErr.seatIds);
        setSelectedSeats((prev) => prev.filter((s) => !takenSet.has(s.id)));
      }
      toast.error(apiErr.message);
      throw apiErr;
    } finally {
      setHoldSubmitting(false);
    }
  }, [holdSubmitting, selectedSeats, userId]);

  const submitPayment = useCallback(
    async (holdId: string): Promise<PaymentOut | null> => {
      if (paymentSubmitting) return null;
      setPaymentSubmitting(true);

      // Persist and reuse ONE idempotency key for this hold's payment attempt
      const idempotencyKey = getOrCreatePaymentIdempotencyKey(holdId);

      try {
        const result = await payForHold(holdId, userId, idempotencyKey);
        const bookingIds = result.bookings.map((b) => b.id);
        saveBookingIdsForUser(userId, bookingIds);
        setSavedBookingIds(loadSavedBookingIds(userId));
        setLastConfirmedBookings(result.bookings);
        clearActiveHold();
        setActiveHold(null);
        toast.success(
          result.idempotent_replay
            ? 'Payment already confirmed — retrieved your existing bookings.'
            : 'Simulated payment succeeded! Your seats are confirmed.'
        );
        return result;
      } catch (err) {
        const apiErr = normalizeApiError(err);
        if (apiErr.status === 409) {
          // Refresh hold state from backend to reveal EXPIRED / CONFIRMED / CANCELLED
          await refreshActiveHold(holdId);
        }
        toast.error(apiErr.message);
        throw apiErr;
      } finally {
        setPaymentSubmitting(false);
      }
    },
    [paymentSubmitting, refreshActiveHold, userId]
  );

  const submitCancel = useCallback(
    async (holdId: string): Promise<boolean> => {
      if (cancelSubmitting) return false;
      setCancelSubmitting(true);
      try {
        await cancelHold(holdId, userId);
        clearActiveHold();
        setActiveHold(null);
        toast.success('Hold cancelled and seats released.');
        return true;
      } catch (err) {
        const apiErr = normalizeApiError(err);
        if (apiErr.status === 409) {
          await refreshActiveHold(holdId);
        }
        toast.error(apiErr.message);
        return false;
      } finally {
        setCancelSubmitting(false);
      }
    },
    [cancelSubmitting, refreshActiveHold, userId]
  );

  const dismissActiveHold = useCallback(() => {
    clearActiveHold();
    setActiveHold(null);
  }, []);

  return (
    <BookingContext.Provider
      value={{
        userId,
        switchGuestSession,
        selectedSeats,
        toggleSeat,
        removeSelectedSeat,
        clearSelection,
        reconcileWithFreshSeats,
        activeHold,
        hydratingHold,
        refreshActiveHold,
        holdSubmitting,
        submitHold,
        paymentSubmitting,
        submitPayment,
        cancelSubmitting,
        submitCancel,
        dismissActiveHold,
        savedBookingIds,
        lastConfirmedBookings,
        setLastConfirmedBookings,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
}

export function useBooking() {
  const ctx = useContext(BookingContext);
  if (!ctx) {
    throw new Error('useBooking must be used within a BookingProvider');
  }
  return ctx;
}
