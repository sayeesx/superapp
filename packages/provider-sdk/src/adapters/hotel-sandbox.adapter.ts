import crypto from 'crypto';
import type { CreateSearchDto } from '@sutra/contracts';
import type {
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
 * Second Full Vertical Slice: Hotel B2B Distributor Sandbox Adapter.
 * Models TBO / Amadeus / Hotelbeds flow: city search, room plans, mandatory pre-book recheck, voucher issuance, cancellation.
 */
export class HotelDistributorSandboxAdapter implements ProviderAdapter {
  readonly descriptor: ProviderDescriptor = {
    code: 'hotel_distributor_sbx',
    displayName: 'BharatStays B2B (Hotel Sandbox)',
    legalEntity: 'Hotel B2B Distribution Sandbox Simulator',
    categories: ['travel_hotel'],
    mode: 'SANDBOX',
    regionCodes: ['IN-KA', 'IN-KL', 'IN-MH', 'IN-GA', 'IN-DL', 'IN-TN'],
    termsUrl: 'https://sutra.local/partner-terms/hotel-gds-sandbox',
    attributionText: 'Hotel rates & confirmation via B2B Hotel Sandbox (Test Mode)',
    fulfilmentOwner: 'Hotel Property & B2B Aggregator (Sandbox)',
    timeoutMs: 4500,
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
    const city = input.destination?.name?.trim() || input.origin?.name?.trim() || 'Bengaluru';
    const checkIn = input.date || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const checkOut = input.returnDate || new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const rooms = Math.max(1, input.rooms || 1);
    const guests = Math.max(1, input.passengers || 2);

    const hotels = [
      {
        code: 'INDH-01',
        name: `The Indiranagar Courtyard, ${city}`,
        roomClass: 'Deluxe King • Breakfast Included',
        area: `Central ${city}`,
        baseNightMinor: 420000,
        taxRate: 0.12,
        rating: 4.6,
        amenities: ['Wi-Fi', 'Breakfast', 'Early Check-in', 'Free Cancel'],
      },
      {
        code: 'MARN-02',
        name: `Veranda Heritage Suites, ${city}`,
        roomClass: 'Executive Studio • Pay Now',
        area: `${city} Business District`,
        baseNightMinor: 580000,
        taxRate: 0.12,
        rating: 4.8,
        amenities: ['Pool', 'Gym', 'Wi-Fi', 'Airport Shuttle'],
      },
      {
        code: 'NEST-03',
        name: `Atrium Urban Stay, ${city}`,
        roomClass: 'Standard Twin • Room Only',
        area: `Near Metro • ${city}`,
        baseNightMinor: 265000,
        taxRate: 0.12,
        rating: 4.3,
        amenities: ['Wi-Fi', '24x7 Desk', 'Workspace'],
      },
    ];

    return hotels.map((h) => {
      const baseMinor = h.baseNightMinor * rooms;
      const gstMinor = Math.round(baseMinor * h.taxRate);
      const totalMinor = baseMinor + gstMinor;
      return {
        providerCode: this.descriptor.code,
        providerName: this.descriptor.displayName,
        providerQuoteRef: `HTL-SBX-${h.code}-${checkIn}-${rooms}`,
        mode: this.descriptor.mode,
        allowsCompetitiveComparison: true,
        supportsHostedCheckout: true,
        title: h.name,
        subtitle: `${h.area} • ${h.roomClass} • ${rooms} room, ${guests} guest(s)`,
        vehicleOrProductClass: h.roomClass,
        amountMinor: totalMinor,
        currency: 'INR',
        fareType: 'UPFRONT',
        pickupEtaMinutes: null,
        estimatedDurationMinutes: null,
        availabilityStatus: 'AVAILABLE',
        quotedAt: now,
        expiresAt: addMinutes(now, 15),
        fareBreakdown: [
          { code: 'ROOM_RATE', label: `Room rate (${rooms} room × 1 night)`, amountMinor: baseMinor, currency: 'INR' },
          { code: 'GST', label: 'Hotel GST (12%)', amountMinor: gstMinor, currency: 'INR' },
        ],
        cancellationPolicy: 'Free cancellation up to 24 hours prior to check-in (14:00 IST). 1-night fee thereafter.',
        fulfilmentOwner: this.descriptor.fulfilmentOwner,
        deepLinkUrl: null,
        metadata: {
          city,
          checkIn,
          checkOut,
          rooms,
          guests,
          rating: h.rating,
          amenities: h.amenities,
          simulateFailureMode: input.simulateFailureMode ?? 'NONE',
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
      expiresAt: expired ? quote.expiresAt : addMinutes(now, 15),
      message: expired
        ? 'Hotel rate hold expired; please refresh availability.'
        : 'Room inventory and GST-inclusive rate verified with hotel sandbox.',
    };
  }

  async createBooking(req: ProviderBookingRequest): Promise<ProviderBookingResult> {
    if (req.simulateOutcome === 'FAILURE_AFTER_PAYMENT') {
      return {
        supported: true,
        outcome: 'FAILED',
        providerBookingRef: null,
        pnrOrVoucherCode: null,
        ticketDetails: {},
        errorCode: 'ROOM_SOLD_OUT',
        errorMessage: 'Last room in category booked elsewhere; triggering automatic refund.',
      };
    }

    const hash = crypto.createHash('sha256').update(req.idempotencyKey).digest('hex').slice(0, 6).toUpperCase();
    const voucher = `HTLVCH${hash}`;
    return {
      supported: true,
      outcome: 'CONFIRMED',
      providerBookingRef: `HTL-${voucher}`,
      pnrOrVoucherCode: voucher,
      ticketDetails: {
        voucherCode: voucher,
        checkInTime: '14:00 IST',
        checkOutTime: '11:00 IST',
        note: 'Sandbox hotel confirmation voucher. Present valid Govt ID at reception in production.',
      },
    };
  }

  async getBooking(providerBookingRef: string) {
    return {
      supported: true as const,
      status: 'CONFIRMED',
      details: { providerBookingRef, mode: 'SANDBOX' },
    };
  }

  async cancelBooking(providerBookingRef: string, paidAmountMinor: number): Promise<ProviderCancelResult> {
    return {
      supported: true,
      cancelled: true,
      providerCancelRef: `CXL-${providerBookingRef}`,
      refundableAmountMinor: paidAmountMinor,
      cancellationFeeMinor: 0,
      currency: 'INR',
      message: 'Free cancellation window applied. 100% refund approved in hotel sandbox.',
    };
  }
}
