import crypto from 'crypto';
import type { CreateSearchDto } from '@sutra/contracts';
import type {
  NotSupportedResult,
  NormalizedProviderQuote,
  ProviderAdapter,
  ProviderBookingRequest,
  ProviderBookingResult,
  ProviderCancelResult,
  ProviderDescriptor,
  RevalidationResult,
} from '../types';

function addMinutes(base: Date, mins: number): Date {
  return new Date(base.getTime() + mins * 60_000);
}

/**
 * ONDC Beckn Mobility Sandbox Adapter (Comparison Permitted under ONDC open network terms).
 */
export class OndcMobilitySandboxAdapter implements ProviderAdapter {
  readonly descriptor: ProviderDescriptor = {
    code: 'ondc_mobility_sbx',
    displayName: 'ONDC Mobility Network (Beckn Sandbox)',
    legalEntity: 'ONDC Open Mobility Buyer NP Sandbox',
    categories: ['mobility'],
    mode: 'SANDBOX',
    regionCodes: ['IN-KA', 'IN-KL', 'IN-TN', 'IN-DL', 'IN-WB'],
    termsUrl: 'https://ondc.org/network-policy/',
    attributionText: 'Open Mobility Seller NPs via ONDC Beckn Protocol (Sandbox)',
    fulfilmentOwner: 'ONDC Mobility Seller NP & Driver Partner',
    timeoutMs: 3500,
    capabilities: {
      search: true,
      quote: true,
      revalidate: true,
      createBooking: true,
      getBooking: true,
      cancelBooking: true,
      refundStatus: true,
      webhook: true,
      allowsCompetitiveComparison: true,
      supportsHostedCheckout: true,
    },
  };

  async search(input: CreateSearchDto): Promise<NormalizedProviderQuote[]> {
    const now = new Date();
    const pickup = input.origin?.name?.trim() || 'Current Pickup';
    const drop = input.destination?.name?.trim() || 'Airport / Destination';
    const pref = input.vehiclePreference ?? 'ALL';

    const items = [
      {
        cls: 'AUTO',
        label: 'ONDC Metered Auto',
        seller: 'Namma / Open Auto Network',
        baseMinor: 11800,
        eta: 4,
        duration: 24,
        fareType: 'ESTIMATED' as const,
      },
      {
        cls: 'MINI',
        label: 'ONDC Hatchback Cab',
        seller: 'Open Mobility Cabs',
        baseMinor: 21500,
        eta: 6,
        duration: 22,
        fareType: 'UPFRONT' as const,
      },
      {
        cls: 'AIRPORT',
        label: 'ONDC Airport Sedan',
        seller: 'Open Airport Transfers',
        baseMinor: 64000,
        eta: 7,
        duration: 42,
        fareType: 'UPFRONT' as const,
      },
    ].filter((i) => pref === 'ALL' || i.cls === pref);

    return items.map((item) => {
      const gst = Math.round(item.baseMinor * 0.05);
      const total = item.baseMinor + gst;
      return {
        providerCode: this.descriptor.code,
        providerName: this.descriptor.displayName,
        providerQuoteRef: `ONDC-MOB-${item.cls}-${now.getTime().toString().slice(-5)}`,
        mode: this.descriptor.mode,
        allowsCompetitiveComparison: true,
        supportsHostedCheckout: true,
        title: `${item.label} • ${item.seller}`,
        subtitle: `${pickup} → ${drop}`,
        vehicleOrProductClass: item.cls,
        amountMinor: total,
        currency: 'INR',
        fareType: item.fareType,
        pickupEtaMinutes: item.eta,
        estimatedDurationMinutes: item.duration,
        availabilityStatus: 'AVAILABLE',
        quotedAt: now,
        expiresAt: addMinutes(now, 5),
        fareBreakdown: [
          { code: 'TRIP_FARE', label: item.fareType === 'ESTIMATED' ? 'Estimated metered fare' : 'Upfront ride fare', amountMinor: item.baseMinor, currency: 'INR' },
          { code: 'GST', label: 'GST (5%)', amountMinor: gst, currency: 'INR' },
        ],
        cancellationPolicy: 'Free cancellation within 3 minutes of driver assignment; ₹25 fee thereafter.',
        fulfilmentOwner: this.descriptor.fulfilmentOwner,
        deepLinkUrl: null,
        metadata: {
          becknVersion: '1.2.0',
          pickup,
          drop,
          fareDisclaimer:
            item.fareType === 'ESTIMATED'
              ? 'Estimated fare; final fare depends on actual route and waiting time.'
              : 'Upfront fare locked for quoted route.',
        },
      };
    });
  }

  async revalidateQuote(quote: {
    providerQuoteRef: string;
    amountMinor: number;
    expiresAt: Date;
    fareBreakdown: NormalizedProviderQuote['fareBreakdown'];
  }): Promise<RevalidationResult> {
    const now = new Date();
    const expired = quote.expiresAt.getTime() <= now.getTime();
    return {
      supported: true,
      valid: !expired,
      expired,
      priceChanged: false,
      previousAmountMinor: quote.amountMinor,
      currentAmountMinor: quote.amountMinor,
      currency: 'INR',
      fareBreakdown: quote.fareBreakdown,
      expiresAt: expired ? quote.expiresAt : addMinutes(now, 5),
      message: expired ? 'Ride quote expired (5-min validity).' : 'ONDC sandbox quote valid.',
    };
  }

  async createBooking(req: ProviderBookingRequest): Promise<ProviderBookingResult> {
    const hash = crypto.createHash('sha256').update(req.idempotencyKey).digest('hex').slice(0, 6).toUpperCase();
    return {
      supported: true,
      outcome: 'CONFIRMED',
      providerBookingRef: `ONDC-RIDE-${hash}`,
      pnrOrVoucherCode: `OTP-${hash.slice(0, 4)}`,
      ticketDetails: {
        rideStartPin: '4829',
        vehicleNumber: 'KL-07-SBX-2041 (Sandbox)',
        driverName: 'Sandbox Driver Partner',
      },
    };
  }

  async getBooking(providerBookingRef: string) {
    return { supported: true as const, status: 'CONFIRMED', details: { providerBookingRef } };
  }

  async cancelBooking(providerBookingRef: string, paidAmountMinor: number): Promise<ProviderCancelResult> {
    return {
      supported: true,
      cancelled: true,
      providerCancelRef: `CXL-${providerBookingRef}`,
      refundableAmountMinor: paidAmountMinor,
      cancellationFeeMinor: 0,
      currency: 'INR',
      message: 'ONDC sandbox ride cancelled within free window.',
    };
  }
}

/**
 * Local Partner Fleet Demo Adapter (Comparison Permitted, explicitly DEMO).
 */
export class PartnerFleetDemoAdapter implements ProviderAdapter {
  readonly descriptor: ProviderDescriptor = {
    code: 'sutra_fleet_demo',
    displayName: 'Local Partner Cabs (Demo Simulator)',
    legalEntity: 'Deterministic Demo Fleet Fixtures',
    categories: ['mobility'],
    mode: 'DEMO',
    regionCodes: ['IN-KL', 'IN-KA'],
    termsUrl: 'https://sutra.local/demo-disclaimer',
    attributionText: 'Deterministic DEMO fixture — not live cab inventory',
    fulfilmentOwner: 'Demo Fleet Fixture (Non-Live)',
    timeoutMs: 3000,
    capabilities: {
      search: true,
      quote: true,
      revalidate: true,
      createBooking: true,
      getBooking: true,
      cancelBooking: true,
      refundStatus: false,
      webhook: false,
      allowsCompetitiveComparison: true,
      supportsHostedCheckout: true,
    },
  };

  async search(input: CreateSearchDto): Promise<NormalizedProviderQuote[]> {
    const now = new Date();
    const pickup = input.origin?.name?.trim() || 'Pickup Point';
    const drop = input.destination?.name?.trim() || 'Drop Point';
    const pref = input.vehiclePreference ?? 'ALL';

    const fleet = [
      { cls: 'BIKE', title: 'City Moto Taxi (Demo)', minor: 7900, eta: 3, dur: 19, fareType: 'ESTIMATED' as const },
      { cls: 'SEDAN', title: 'Prime City Sedan (Demo)', minor: 27900, eta: 5, dur: 21, fareType: 'UPFRONT' as const },
      { cls: 'AIRPORT', title: 'Fixed Airport Cruiser (Demo)', minor: 61500, eta: 8, dur: 40, fareType: 'UPFRONT' as const },
    ].filter((f) => pref === 'ALL' || f.cls === pref);

    return fleet.map((f) => ({
      providerCode: this.descriptor.code,
      providerName: this.descriptor.displayName,
      providerQuoteRef: `DEMO-CAB-${f.cls}-${now.getTime().toString().slice(-5)}`,
      mode: 'DEMO',
      allowsCompetitiveComparison: true,
      supportsHostedCheckout: true,
      title: f.title,
      subtitle: `${pickup} → ${drop} • Demo fixture`,
      vehicleOrProductClass: f.cls,
      amountMinor: f.minor,
      currency: 'INR',
      fareType: f.fareType,
      pickupEtaMinutes: f.eta,
      estimatedDurationMinutes: f.dur,
      availabilityStatus: 'AVAILABLE',
      quotedAt: now,
      expiresAt: addMinutes(now, 8),
      fareBreakdown: [{ code: 'DEMO_FARE', label: 'Simulated base + taxes', amountMinor: f.minor, currency: 'INR' }],
      cancellationPolicy: 'Demo booking — no real dispatch or charge occurs.',
      fulfilmentOwner: this.descriptor.fulfilmentOwner,
      deepLinkUrl: null,
      metadata: { demoWarning: 'Deterministic demo fixture only.', pickup, drop },
    }));
  }

  async revalidateQuote(quote: {
    providerQuoteRef: string;
    amountMinor: number;
    expiresAt: Date;
    fareBreakdown: NormalizedProviderQuote['fareBreakdown'];
  }): Promise<RevalidationResult> {
    return {
      supported: true,
      valid: quote.expiresAt.getTime() > Date.now(),
      expired: quote.expiresAt.getTime() <= Date.now(),
      priceChanged: false,
      previousAmountMinor: quote.amountMinor,
      currentAmountMinor: quote.amountMinor,
      currency: 'INR',
      fareBreakdown: quote.fareBreakdown,
      expiresAt: addMinutes(new Date(), 8),
      message: 'Demo fixture quote revalidated.',
    };
  }

  async createBooking(req: ProviderBookingRequest): Promise<ProviderBookingResult> {
    return {
      supported: true,
      outcome: 'CONFIRMED',
      providerBookingRef: `DEMO-RIDE-${req.bookingId.slice(0, 8).toUpperCase()}`,
      pnrOrVoucherCode: 'DEMO-PIN-1234',
      ticketDetails: { demoNotice: 'Simulated demo confirmation. No real vehicle dispatched.' },
    };
  }

  async getBooking(providerBookingRef: string) {
    return { supported: true as const, status: 'CONFIRMED', details: { providerBookingRef, mode: 'DEMO' } };
  }

  async cancelBooking(providerBookingRef: string, paidAmountMinor: number): Promise<ProviderCancelResult> {
    return {
      supported: true,
      cancelled: true,
      providerCancelRef: `CXL-${providerBookingRef}`,
      refundableAmountMinor: paidAmountMinor,
      cancellationFeeMinor: 0,
      currency: 'INR',
      message: 'Demo ride cancelled.',
    };
  }
}

/**
 * Terms-compliant External Handoff (DEEPLINK / UNAVAILABLE) Adapter factory.
 * Used for Uber, Ola, Rapido, Swiggy, IRCTC, BookMyShow — NEVER scrapes, NEVER fabricates prices,
 * NEVER enters competitive price comparison.
 */
export class ExternalHandoffAdapter implements ProviderAdapter {
  constructor(
    public readonly descriptor: ProviderDescriptor,
    private readonly buildDeepLink: (input: CreateSearchDto) => string,
    private readonly subtitleNote: string,
  ) {}

  async search(input: CreateSearchDto): Promise<NormalizedProviderQuote[]> {
    if (this.descriptor.mode === 'UNAVAILABLE') return [];
    const now = new Date();
    const url = this.buildDeepLink(input);
    return [
      {
        providerCode: this.descriptor.code,
        providerName: this.descriptor.displayName,
        providerQuoteRef: `EXT-${this.descriptor.code}-${now.getTime()}`,
        mode: 'DEEPLINK',
        allowsCompetitiveComparison: false,
        supportsHostedCheckout: false,
        title: `Continue on ${this.descriptor.displayName}`,
        subtitle: this.subtitleNote,
        vehicleOrProductClass: 'EXTERNAL_HANDOFF',
        amountMinor: 0,
        currency: 'INR',
        fareType: 'ESTIMATED',
        pickupEtaMinutes: null,
        estimatedDurationMinutes: null,
        availabilityStatus: 'AVAILABLE',
        quotedAt: now,
        expiresAt: addMinutes(now, 30),
        fareBreakdown: [],
        cancellationPolicy: `Booking, live pricing, payment and cancellations occur directly on ${this.descriptor.displayName}.`,
        fulfilmentOwner: this.descriptor.fulfilmentOwner,
        deepLinkUrl: url,
        metadata: {
          handoffDisclaimer: `Live fares are not fetched or compared here because ${this.descriptor.displayName} API terms require written commercial permission.`,
        },
      },
    ];
  }

  private notSupported(action: string): NotSupportedResult {
    return {
      supported: false,
      code: 'OPERATION_NOT_SUPPORTED',
      reason: `${this.descriptor.displayName} is configured as ${this.descriptor.mode}; ${action} occurs directly on the provider platform.`,
      deepLinkUrl: this.descriptor.termsUrl,
    };
  }

  async revalidateQuote(): Promise<NotSupportedResult> {
    return this.notSupported('quote revalidation');
  }
  async createBooking(): Promise<NotSupportedResult> {
    return this.notSupported('booking creation');
  }
  async getBooking(): Promise<NotSupportedResult> {
    return this.notSupported('booking status lookup');
  }
  async cancelBooking(): Promise<NotSupportedResult> {
    return this.notSupported('cancellation');
  }
}
