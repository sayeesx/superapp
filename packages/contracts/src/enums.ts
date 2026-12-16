import { z } from 'zod';

/** Honest provider integration status modes — never fabricate LIVE_PARTNER */
export const IntegrationModeSchema = z.enum([
  'LIVE_PARTNER',
  'SANDBOX',
  'DEMO',
  'DEEPLINK',
  'UNAVAILABLE',
]);
export type IntegrationMode = z.infer<typeof IntegrationModeSchema>;

export const UserRoleSchema = z.enum(['CUSTOMER', 'SUPPORT', 'ADMIN']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const ServiceCategoryCodeSchema = z.enum([
  'mobility',
  'travel_bus',
  'travel_hotel',
  'travel_flight',
  'travel_train',
  'food',
  'entertainment',
  'public_transit',
  'shopping',
]);
export type ServiceCategoryCode = z.infer<typeof ServiceCategoryCodeSchema>;

export const FareTypeSchema = z.enum(['ESTIMATED', 'UPFRONT', 'FINAL']);
export type FareType = z.infer<typeof FareTypeSchema>;

export const AvailabilityStatusSchema = z.enum([
  'AVAILABLE',
  'LIMITED',
  'WAITLIST',
  'UNAVAILABLE',
]);
export type AvailabilityStatus = z.infer<typeof AvailabilityStatusSchema>;

export const BookingStatusSchema = z.enum([
  'DRAFT',
  'QUOTED',
  'REVALIDATING',
  'QUOTE_EXPIRED',
  'PAYMENT_PENDING',
  'PAYMENT_FAILED',
  'PROVIDER_PENDING',
  'PROVIDER_FAILED',
  'PENDING_RECONCILIATION',
  'CONFIRMED',
  'CANCEL_REQUESTED',
  'CANCELLED',
  'REFUND_PENDING',
  'REFUNDED',
  'EXPIRED',
]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const PaymentStatusSchema = z.enum([
  'CREATED',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'REFUND_INITIATED',
  'REFUNDED',
]);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

export const RefundStatusSchema = z.enum([
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
]);
export type RefundStatus = z.infer<typeof RefundStatusSchema>;

export const SupportCaseStatusSchema = z.enum([
  'OPEN',
  'IN_PROGRESS',
  'WAITING_PROVIDER',
  'RESOLVED',
  'CLOSED',
]);
export type SupportCaseStatus = z.infer<typeof SupportCaseStatusSchema>;

export const StandardApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  requestId: z.string(),
  retryable: z.boolean(),
  details: z.record(z.unknown()).optional(),
});
export type StandardApiError = z.infer<typeof StandardApiErrorSchema>;

export const MoneyMinorSchema = z.object({
  amountMinor: z.number().int().nonnegative(),
  currency: z.string().length(3).default('INR'),
});
export type MoneyMinor = z.infer<typeof MoneyMinorSchema>;

export const FareBreakdownItemSchema = z.object({
  code: z.string(),
  label: z.string(),
  amountMinor: z.number().int(),
  currency: z.string().length(3).default('INR'),
});
export type FareBreakdownItem = z.infer<typeof FareBreakdownItemSchema>;
