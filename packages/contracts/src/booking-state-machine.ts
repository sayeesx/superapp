import type { BookingStatus } from './enums';

/**
 * Authoritative booking state machine transitions.
 * Enforced server-side before every booking status mutation.
 * Rule: PAYMENT_PENDING can NEVER transition directly to CONFIRMED without PROVIDER_PENDING verification.
 */
export const ALLOWED_BOOKING_TRANSITIONS: Readonly<Record<BookingStatus, readonly BookingStatus[]>> = {
  DRAFT: ['QUOTED', 'EXPIRED'],
  QUOTED: ['REVALIDATING', 'QUOTE_EXPIRED', 'EXPIRED'],
  REVALIDATING: ['PAYMENT_PENDING', 'QUOTE_EXPIRED', 'PROVIDER_FAILED', 'EXPIRED'],
  QUOTE_EXPIRED: [],
  PAYMENT_PENDING: ['PROVIDER_PENDING', 'PAYMENT_FAILED', 'EXPIRED'],
  PAYMENT_FAILED: ['PAYMENT_PENDING', 'EXPIRED'],
  PROVIDER_PENDING: ['CONFIRMED', 'PROVIDER_FAILED', 'PENDING_RECONCILIATION'],
  PROVIDER_FAILED: ['REFUND_PENDING', 'PENDING_RECONCILIATION'],
  PENDING_RECONCILIATION: ['CONFIRMED', 'PROVIDER_FAILED', 'REFUND_PENDING', 'CANCELLED'],
  CONFIRMED: ['CANCEL_REQUESTED'],
  CANCEL_REQUESTED: ['CANCELLED', 'REFUND_PENDING', 'CONFIRMED'],
  CANCELLED: ['REFUND_PENDING', 'REFUNDED'],
  REFUND_PENDING: ['REFUNDED'],
  REFUNDED: [],
  EXPIRED: [],
};

export function canTransitionBookingStatus(from: BookingStatus, to: BookingStatus): boolean {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[from];
  return allowed.includes(to);
}

export function assertValidBookingTransition(from: BookingStatus, to: BookingStatus): void {
  if (!canTransitionBookingStatus(from, to)) {
    throw new Error(`Invalid booking state transition: ${from} -> ${to}`);
  }
}

export const TERMINAL_BOOKING_STATES: ReadonlySet<BookingStatus> = new Set([
  'QUOTE_EXPIRED',
  'REFUNDED',
  'EXPIRED',
]);

export function isCancellableBookingStatus(status: BookingStatus): boolean {
  return status === 'CONFIRMED' || status === 'PENDING_RECONCILIATION';
}
