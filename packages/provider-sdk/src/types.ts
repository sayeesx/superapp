import type {
  AvailabilityStatus,
  CreateSearchDto,
  FareBreakdownItem,
  FareType,
  IntegrationMode,
  ServiceCategoryCode,
} from '@sutra/contracts';

export interface ProviderCapabilities {
  search: boolean;
  quote: boolean;
  revalidate: boolean;
  createBooking: boolean;
  getBooking: boolean;
  cancelBooking: boolean;
  refundStatus: boolean;
  webhook: boolean;
  allowsCompetitiveComparison: boolean;
  supportsHostedCheckout: boolean;
}

export interface ProviderDescriptor {
  code: string;
  displayName: string;
  legalEntity: string;
  categories: ServiceCategoryCode[];
  mode: IntegrationMode;
  regionCodes: string[];
  termsUrl: string;
  attributionText: string;
  fulfilmentOwner: string;
  capabilities: ProviderCapabilities;
  timeoutMs: number;
}

export interface NormalizedProviderQuote {
  providerCode: string;
  providerName: string;
  providerQuoteRef: string;
  mode: IntegrationMode;
  allowsCompetitiveComparison: boolean;
  supportsHostedCheckout: boolean;
  title: string;
  subtitle: string;
  vehicleOrProductClass: string;
  amountMinor: number;
  currency: 'INR';
  fareType: FareType;
  pickupEtaMinutes: number | null;
  estimatedDurationMinutes: number | null;
  availabilityStatus: AvailabilityStatus;
  quotedAt: Date;
  expiresAt: Date;
  fareBreakdown: FareBreakdownItem[];
  cancellationPolicy: string;
  fulfilmentOwner: string;
  deepLinkUrl: string | null;
  metadata: Record<string, unknown>;
}

export interface NotSupportedResult {
  supported: false;
  code: 'OPERATION_NOT_SUPPORTED';
  reason: string;
  deepLinkUrl?: string;
}

export interface RevalidationResult {
  supported: true;
  valid: boolean;
  expired: boolean;
  priceChanged: boolean;
  previousAmountMinor: number;
  currentAmountMinor: number;
  currency: 'INR';
  fareBreakdown: FareBreakdownItem[];
  expiresAt: Date;
  message: string;
}

export interface ProviderBookingRequest {
  bookingId: string;
  idempotencyKey: string;
  providerQuoteRef: string;
  amountMinor: number;
  currency: 'INR';
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  payload: Record<string, unknown>;
  simulateOutcome?: 'SUCCESS' | 'TIMEOUT' | 'FAILURE_AFTER_PAYMENT';
}

export interface ProviderBookingResult {
  supported: true;
  outcome: 'CONFIRMED' | 'PENDING' | 'FAILED' | 'TIMEOUT';
  providerBookingRef: string | null;
  pnrOrVoucherCode: string | null;
  ticketDetails: Record<string, unknown>;
  errorCode?: string;
  errorMessage?: string;
}

export interface ProviderCancelResult {
  supported: true;
  cancelled: boolean;
  providerCancelRef: string;
  refundableAmountMinor: number;
  cancellationFeeMinor: number;
  currency: 'INR';
  message: string;
}

export interface ProviderWebhookNormalized {
  externalEventId: string;
  eventType: 'BOOKING_CONFIRMED' | 'BOOKING_FAILED' | 'BOOKING_CANCELLED' | 'REFUND_COMPLETED';
  providerBookingRef: string;
  bookingId?: string;
  metadata: Record<string, unknown>;
}

export interface ProviderAdapter {
  readonly descriptor: ProviderDescriptor;

  search(input: CreateSearchDto): Promise<NormalizedProviderQuote[]>;

  revalidateQuote(
    quote: {
      providerQuoteRef: string;
      amountMinor: number;
      expiresAt: Date;
      fareBreakdown: FareBreakdownItem[];
      metadata: Record<string, unknown>;
    },
  ): Promise<RevalidationResult | NotSupportedResult>;

  createBooking(
    req: ProviderBookingRequest,
  ): Promise<ProviderBookingResult | NotSupportedResult>;

  getBooking(
    providerBookingRef: string,
  ): Promise<{ supported: true; status: string; details: Record<string, unknown> } | NotSupportedResult>;

  cancelBooking(
    providerBookingRef: string,
    paidAmountMinor: number,
    reasonCode: string,
  ): Promise<ProviderCancelResult | NotSupportedResult>;

  parseWebhook?(payload: Record<string, unknown>): ProviderWebhookNormalized | NotSupportedResult;
}
