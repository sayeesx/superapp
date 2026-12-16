import { describe, expect, it } from 'vitest';
import {
  assertValidBookingTransition,
  canTransitionBookingStatus,
  CreateBookingSchema,
  IndianPhoneSchema,
  sumMinorUnits,
} from './index';

describe('Booking State Machine', () => {
  it('enforces valid happy-path transitions', () => {
    expect(canTransitionBookingStatus('DRAFT', 'QUOTED')).toBe(true);
    expect(canTransitionBookingStatus('QUOTED', 'REVALIDATING')).toBe(true);
    expect(canTransitionBookingStatus('REVALIDATING', 'PAYMENT_PENDING')).toBe(true);
    expect(canTransitionBookingStatus('PAYMENT_PENDING', 'PROVIDER_PENDING')).toBe(true);
    expect(canTransitionBookingStatus('PROVIDER_PENDING', 'CONFIRMED')).toBe(true);
  });

  it('forbids confirming a booking directly from PAYMENT_PENDING without provider confirmation', () => {
    expect(canTransitionBookingStatus('PAYMENT_PENDING', 'CONFIRMED')).toBe(false);
    expect(() => assertValidBookingTransition('PAYMENT_PENDING', 'CONFIRMED')).toThrow(
      /Invalid booking state transition/,
    );
  });

  it('supports provider failure reconciliation and refund path', () => {
    expect(canTransitionBookingStatus('PROVIDER_PENDING', 'PENDING_RECONCILIATION')).toBe(true);
    expect(canTransitionBookingStatus('PENDING_RECONCILIATION', 'REFUND_PENDING')).toBe(true);
    expect(canTransitionBookingStatus('REFUND_PENDING', 'REFUNDED')).toBe(true);
    expect(canTransitionBookingStatus('REFUNDED', 'CONFIRMED')).toBe(false);
  });
});

describe('Boundary Schemas & Minor Unit Arithmetic', () => {
  it('validates Indian E.164 phone numbers', () => {
    expect(IndianPhoneSchema.safeParse('+919876543210').success).toBe(true);
    expect(IndianPhoneSchema.safeParse('9876543210').success).toBe(false);
    expect(IndianPhoneSchema.safeParse('+911234567890').success).toBe(false);
  });

  it('sums integer paise without floating point drift', () => {
    expect(
      sumMinorUnits([
        { amountMinor: 49900 },
        { amountMinor: 2495 },
        { amountMinor: 1500 },
      ]),
    ).toBe(53895);
  });

  it('rejects malformed booking payloads', () => {
    const res = CreateBookingSchema.safeParse({
      quoteId: 'not-a-uuid',
      contactName: 'A',
      contactPhone: '1234',
    });
    expect(res.success).toBe(false);
  });
});
