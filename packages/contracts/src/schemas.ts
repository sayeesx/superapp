import { z } from 'zod';
import {
  FareBreakdownItemSchema,
  FareTypeSchema,
  IntegrationModeSchema,
  ServiceCategoryCodeSchema,
} from './enums';

// ─── Authentication & Profile ────────────────────────────────────────────────

export const IndianPhoneSchema = z
  .string()
  .trim()
  .regex(/^\+91[6-9]\d{9}$/, 'Enter a valid Indian mobile number in +91XXXXXXXXXX format');

export const OtpRequestSchema = z.object({
  phoneE164: IndianPhoneSchema,
  deviceId: z.string().min(4).max(120).optional(),
});
export type OtpRequestDto = z.infer<typeof OtpRequestSchema>;

export const OtpVerifySchema = z.object({
  phoneE164: IndianPhoneSchema,
  otpCode: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  deviceId: z.string().min(4).max(120).optional(),
  displayName: z.string().min(2).max(80).optional(),
});
export type OtpVerifyDto = z.infer<typeof OtpVerifySchema>;

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(20),
});

export const UpdateProfileSchema = z.object({
  displayName: z.string().min(2).max(80).optional(),
  email: z.string().email().optional().or(z.literal('')),
  preferredLocale: z.enum(['en-IN', 'hi-IN', 'ml-IN']).optional(),
  travelPreferences: z
    .object({
      seatPreference: z.enum(['WINDOW', 'AISLE', 'ANY']).optional(),
      mealPreference: z.enum(['VEG', 'NON_VEG', 'JAIN', 'ANY']).optional(),
      defaultCity: z.string().max(60).optional(),
    })
    .optional(),
  notificationPreferences: z
    .object({
      bookingUpdates: z.boolean().optional(),
      priceAlerts: z.boolean().optional(),
      promotionalOffers: z.boolean().optional(),
    })
    .optional(),
  privacySettings: z
    .object({
      shareLocationForDiscovery: z.boolean().optional(),
      analyticsConsent: z.boolean().optional(),
    })
    .optional(),
});
export type UpdateProfileDto = z.infer<typeof UpdateProfileSchema>;

export const SavedLocationCreateSchema = z.object({
  label: z.string().min(2).max(40),
  addressLine: z.string().min(4).max(200),
  city: z.string().min(2).max(60),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type SavedLocationCreateDto = z.infer<typeof SavedLocationCreateSchema>;

// ─── Search & Discovery ──────────────────────────────────────────────────────

export const GeoPointSchema = z.object({
  name: z.string().min(1).max(120),
  city: z.string().max(80).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export type GeoPoint = z.infer<typeof GeoPointSchema>;

export const CreateSearchSchema = z.object({
  categoryCode: ServiceCategoryCodeSchema,
  query: z.string().max(160).optional(),
  origin: GeoPointSchema.optional(),
  destination: GeoPointSchema.optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  passengers: z.number().int().min(1).max(9).default(1),
  rooms: z.number().int().min(1).max(5).optional(),
  vehiclePreference: z.enum(['ALL', 'AUTO', 'BIKE', 'MINI', 'SEDAN', 'SUV', 'AIRPORT']).optional(),
  cuisine: z.string().max(40).optional(),
  sortBy: z.enum(['CHEAPEST', 'FASTEST_PICKUP', 'SHORTEST_JOURNEY', 'RATING', 'DEPARTURE']).optional(),
  simulateFailureMode: z
    .enum(['NONE', 'PRICE_CHANGE', 'QUOTE_EXPIRED', 'PROVIDER_TIMEOUT', 'PROVIDER_FAIL_AFTER_PAYMENT'])
    .optional(),
});
export type CreateSearchDto = z.infer<typeof CreateSearchSchema>;

export const GlobalSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(160),
  city: z.string().max(80).optional(),
});

// ─── Bookings, Payments, Cancellations & Support ─────────────────────────────

export const TravellerDetailSchema = z.object({
  fullName: z.string().min(2).max(100),
  age: z.number().int().min(1).max(120).optional(),
  gender: z.enum(['M', 'F', 'O']).optional(),
  seatOrRoomPreference: z.string().max(40).optional(),
});

export const CreateBookingSchema = z.object({
  quoteId: z.string().uuid(),
  contactName: z.string().min(2).max(100),
  contactPhone: IndianPhoneSchema,
  contactEmail: z.string().email().optional(),
  travellers: z.array(TravellerDetailSchema).min(1).max(9).optional(),
  deliveryAddress: z.string().min(5).max(240).optional(),
  specialInstructions: z.string().max(300).optional(),
  selectedSeats: z.array(z.string().max(12)).max(9).optional(),
  cartItems: z
    .array(
      z.object({
        itemId: z.string(),
        name: z.string(),
        quantity: z.number().int().min(1).max(20),
        unitPriceMinor: z.number().int().nonnegative(),
        customization: z.string().max(120).optional(),
      }),
    )
    .optional(),
  simulateProviderOutcome: z
    .enum(['SUCCESS', 'TIMEOUT', 'FAILURE_AFTER_PAYMENT'])
    .optional(),
});
export type CreateBookingDto = z.infer<typeof CreateBookingSchema>;

export const CancelBookingSchema = z.object({
  reasonCode: z.enum([
    'CHANGE_OF_PLANS',
    'BOOKED_BY_MISTAKE',
    'BETTER_PRICE_FOUND',
    'PROVIDER_DELAY',
    'OTHER',
  ]),
  notes: z.string().max(300).optional(),
});
export type CancelBookingDto = z.infer<typeof CancelBookingSchema>;

export const PaymentGatewayChoiceSchema = z.enum(['cashfree', 'razorpay']);
export type PaymentGatewayChoice = z.infer<typeof PaymentGatewayChoiceSchema>;

export const CreatePaymentIntentSchema = z.object({
  gateway: PaymentGatewayChoiceSchema.optional(),
});
export type CreatePaymentIntentDto = z.infer<typeof CreatePaymentIntentSchema>;

export const VerifyPaymentSchema = z
  .object({
    paymentId: z.string().uuid(),
    gatewayOrderRef: z.string().min(4),
    gateway: PaymentGatewayChoiceSchema.optional(),
    gatewayPaymentRef: z.string().min(4).optional(),
    gatewaySignature: z.string().min(16).optional(),
    simulateGatewayStatus: z.enum(['CAPTURED', 'FAILED']).optional(),
  })
  .superRefine((val, ctx) => {
    // Legacy Razorpay-compatible verification requires both paymentRef and HMAC signature
    if (val.gateway === 'razorpay') {
      if (!val.gatewayPaymentRef) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gatewayPaymentRef'],
          message: 'gatewayPaymentRef is required for Razorpay verification.',
        });
      }
      if (!val.gatewaySignature) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gatewaySignature'],
          message: 'gatewaySignature is required for Razorpay verification.',
        });
      }
    }
  });
export type VerifyPaymentDto = z.infer<typeof VerifyPaymentSchema>;

export const CreateSupportCaseSchema = z.object({
  bookingId: z.string().uuid().optional(),
  category: z.enum([
    'BOOKING_ISSUE',
    'PAYMENT_DEDUCTED_NOT_CONFIRMED',
    'CANCELLATION_REFUND',
    'PROVIDER_COMPLAINT',
    'ACCOUNT_PRIVACY',
    'OTHER',
  ]),
  subject: z.string().min(4).max(140),
  description: z.string().min(10).max(1500),
});
export type CreateSupportCaseDto = z.infer<typeof CreateSupportCaseSchema>;

export const AdminToggleFeatureFlagSchema = z.object({
  key: z.string().min(2).max(80),
  enabled: z.boolean(),
  description: z.string().max(240).optional(),
});

export const AdminUpdateSupportCaseSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'WAITING_PROVIDER', 'RESOLVED', 'CLOSED']),
  resolutionNote: z.string().max(600).optional(),
});

// ─── Response Types ──────────────────────────────────────────────────────────

export const QuoteItemViewSchema = z.object({
  id: z.string().uuid(),
  searchSessionId: z.string().uuid(),
  providerCode: z.string(),
  providerName: z.string(),
  mode: IntegrationModeSchema,
  allowsCompetitiveComparison: z.boolean(),
  supportsHostedCheckout: z.boolean(),
  title: z.string(),
  subtitle: z.string(),
  vehicleOrProductClass: z.string(),
  amountMinor: z.number().int().nonnegative(),
  currency: z.string(),
  fareType: FareTypeSchema,
  pickupEtaMinutes: z.number().int().nonnegative().nullable(),
  estimatedDurationMinutes: z.number().int().nonnegative().nullable(),
  availabilityStatus: z.string(),
  quotedAt: z.string(),
  expiresAt: z.string(),
  fareBreakdown: z.array(FareBreakdownItemSchema),
  cancellationPolicy: z.string(),
  fulfilmentOwner: z.string(),
  deepLinkUrl: z.string().url().nullable(),
  metadata: z.record(z.unknown()),
});
export type QuoteItemView = z.infer<typeof QuoteItemViewSchema>;

/** Compute total minor units safely using integer arithmetic only */
export function sumMinorUnits(items: ReadonlyArray<{ amountMinor: number }>): number {
  return items.reduce((acc, item) => acc + Math.trunc(item.amountMinor), 0);
}
