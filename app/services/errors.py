"""Domain errors. main.py maps each one to an HTTP response."""


class BookingError(Exception):
    status_code = 400
    code = "booking_error"

    def __init__(self, message: str, **extra):
        super().__init__(message)
        self.message = message
        self.extra = extra


class ShowNotFoundError(BookingError):
    status_code = 404
    code = "show_not_found"


class SeatNotFoundError(BookingError):
    status_code = 404
    code = "seat_not_found"


class HoldNotFoundError(BookingError):
    status_code = 404
    code = "hold_not_found"


class BookingNotFoundError(BookingError):
    status_code = 404
    code = "booking_not_found"


class SeatsUnavailableError(BookingError):
    status_code = 409
    code = "seats_unavailable"


class HoldExpiredError(BookingError):
    status_code = 409
    code = "hold_expired"


class HoldNotActiveError(BookingError):
    status_code = 409
    code = "hold_not_active"


class SeatsNoLongerHeldError(BookingError):
    status_code = 409
    code = "seats_no_longer_held"


class IdempotencyConflictError(BookingError):
    status_code = 409
    code = "idempotency_conflict"


class DuplicateBookingError(BookingError):
    status_code = 409
    code = "duplicate_booking"


class HoldOwnershipError(BookingError):
    status_code = 403
    code = "not_hold_owner"


class PaymentDeclinedError(BookingError):
    status_code = 402
    code = "payment_declined"
