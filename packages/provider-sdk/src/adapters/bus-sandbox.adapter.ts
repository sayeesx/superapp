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
  ProviderWebhookNormalized,
  RevalidationResult,
} from '../types';

function addMinutes(base: Date, mins: number): Date {
  return new Date(base.getTime() + mins * 60_000);
}

/**
 * Primary MVP Vertical Slice: Intercity Bus GDS Sandbox Adapter.
 * Models Bitla / Mantis / RedBus B2B GDS contract: route search, seat layout,
 * pre-book fare revalidation, booking confirmation PNR, webhook events, and cancellation refunds.
 */
export class BusDistributorSandboxAdapter implements ProviderAdapter {
  readonly descriptor: ProviderDescriptor = {
    code: 'bus_distributor_sbx',
    displayName: 'Intercity Bus Network (GDS Sandbox)',
    legalEntity: 'Indian Intercity Bus GDS Sandbox Simulator',
    categories: ['travel_bus'],
    mode: 'SANDBOX',
    regionCodes: ['IN-KL', 'IN-KA', 'IN-TN', 'IN-MH', 'IN-DL', 'IN-TS'],
    termsUrl: 'https://sutra.local/partner-terms/bus-gds-sandbox',
    attributionText: 'Inventory fulfilled via B2B Bus GDS Sandbox (Test Mode)',
    fulfilmentOwner: 'Bus Operator & B2B Bus Distributor (Sandbox)',
    timeoutMs: 4000,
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
    const origin = input.origin?.name?.trim() || 'Kozhikode';
    const destination = input.destination?.name?.trim() || 'Kochi';
    const travelDate = input.date || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const passengers = Math.max(1, input.passengers || 1);

    if (input.simulateFailureMode === 'PROVIDER_TIMEOUT') {
      throw new Error('PROVIDER_TIMEOUT');
    }

    const routes = [
      {
        suffix: 'KSRTC-SW',
        operator: 'Malabar Swift Volvo Multi-Axle',
        busType: 'AC Sleeper / Semi-Sleeper (2+1)',
        departure: '22:15',
        arrival: '03:35',
        durationMin: 320,
        basePerSeatMinor: 64900,
        seatsLeft: 14,
        boarding: `${origin} KSRTC Stand / Bypass`,
        dropping: `${destination} Vyttila Mobility Hub`,
        rating: 4.6,
        availableSeats: ['L1', 'L2', 'L4', 'L5', 'U1', 'U2', 'U6', 'U8'],
      },
      {
        suffix: 'KALLADA-AC',
        operator: 'Dakshin Express Mercedes Glider',
        busType: 'AC Semi-Sleeper (2+2)',
        departure: '06:30',
        arrival: '11:20',
        durationMin: 290,
        basePerSeatMinor: 49900,
        seatsLeft: 9,
        boarding: `${origin} Mavoor Road Junction`,
        dropping: `${destination} Edappally Bypass`,
        rating: 4.4,
        availableSeats: ['A1', 'A2', 'B3', 'B4', 'C1', 'C2', 'D4'],
      },
      {
        suffix: 'GREEN-EV',
        operator: 'Sahyadri Electric Intercity',
        busType: 'EV AC Executive Seater',
        departure: '14:00',
        arrival: '19:10',
        durationMin: 310,
        basePerSeatMinor: 55000,
        seatsLeft: 6,
        boarding: `${origin} Central Hub`,
        dropping: `${destination} Kaloor Stand`,
        rating: 4.7,
        availableSeats: ['1A', '1B', '2C', '3A', '3B', '4D'],
      },
    ];

    const expiresMinutes = input.simulateFailureMode === 'QUOTE_EXPIRED' ? -2 : 12;

    return routes.map((r) => {
      const baseMinor = r.basePerSeatMinor * passengers;
      const gstMinor = Math.round(baseMinor * 0.05);
      const platformFeeMinor = 2500;
      const totalMinor = baseMinor + gstMinor + platformFeeMinor;
      return {
        providerCode: this.descriptor.code,
        providerName: this.descriptor.displayName,
        providerQuoteRef: `BUS-SBX-${r.suffix}-${travelDate}-${passengers}`,
        mode: this.descriptor.mode,
        allowsCompetitiveComparison: true,
        supportsHostedCheckout: true,
        title: r.operator,
        subtitle: `${origin} → ${destination} • ${r.departure} – ${r.arrival} • ${r.busType}`,
        vehicleOrProductClass: r.busType,
        amountMinor: totalMinor,
        currency: 'INR',
        fareType: 'UPFRONT',
        pickupEtaMinutes: null,
        estimatedDurationMinutes: r.durationMin,
        availabilityStatus: r.seatsLeft <= 6 ? 'LIMITED' : 'AVAILABLE',
        quotedAt: now,
        expiresAt: addMinutes(now, expiresMinutes),
        fareBreakdown: [
          { code: 'BASE_FARE', label: `Base fare (${passengers} seat${passengers > 1 ? 's' : ''})`, amountMinor: baseMinor, currency: 'INR' },
          { code: 'GST', label: 'GST (5%)', amountMinor: gstMinor, currency: 'INR' },
          { code: 'CONVENIENCE_FEE', label: 'Platform booking fee (disclosed)', amountMinor: platformFeeMinor, currency: 'INR' },
        ],
        cancellationPolicy: 'Free cancellation up to 12 hours before departure; 50% refund between 4–12 hours; non-refundable within 4 hours.',
        fulfilmentOwner: this.descriptor.fulfilmentOwner,
        deepLinkUrl: null,
        metadata: {
          origin,
          destination,
          travelDate,
          departureTime: r.departure,
          arrivalTime: r.arrival,
          boardingPoint: r.boarding,
          droppingPoint: r.dropping,
          seatsLeft: r.seatsLeft,
          availableSeats: r.availableSeats,
          passengers,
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
    metadata: Record<string, unknown>;
  }): Promise<RevalidationResult> {
    const now = new Date();
    if (quote.expiresAt.getTime() <= now.getTime()) {
      return {
        supported: true,
        valid: false,
        expired: true,
        priceChanged: false,
        previousAmountMinor: quote.amountMinor,
        currentAmountMinor: quote.amountMinor,
        currency: 'INR',
        fareBreakdown: quote.fareBreakdown,
        expiresAt: quote.expiresAt,
        message: 'This bus fare quote has expired. Please run a fresh search for current seat availability.',
      };
    }

    if (quote.metadata['simulateFailureMode'] === 'PRICE_CHANGE') {
      const surgeMinor = 5000;
      const updatedTotal = quote.amountMinor + surgeMinor;
      return {
        supported: true,
        valid: true,
        expired: false,
        priceChanged: true,
        previousAmountMinor: quote.amountMinor,
        currentAmountMinor: updatedTotal,
        currency: 'INR',
        fareBreakdown: [
          ...quote.fareBreakdown,
          { code: 'OPERATOR_REPRICE', label: 'Operator dynamic seat adjustment', amountMinor: surgeMinor, currency: 'INR' },
        ],
        expiresAt: addMinutes(now, 10),
        message: 'Operator updated the fare by ₹50 during pre-booking revalidation.',
      };
    }

    return {
      supported: true,
      valid: true,
      expired: false,
      priceChanged: false,
      previousAmountMinor: quote.amountMinor,
      currentAmountMinor: quote.amountMinor,
      currency: 'INR',
      fareBreakdown: quote.fareBreakdown,
      expiresAt: addMinutes(now, 10),
      message: 'Seat availability and upfront fare verified with bus distributor sandbox.',
    };
  }

  async createBooking(req: ProviderBookingRequest): Promise<ProviderBookingResult> {
    if (req.simulateOutcome === 'TIMEOUT') {
      return {
        supported: true,
        outcome: 'TIMEOUT',
        providerBookingRef: null,
        pnrOrVoucherCode: null,
        ticketDetails: {},
        errorCode: 'PROVIDER_TIMEOUT',
        errorMessage: 'Bus GDS sandbox did not respond before timeout; queued for reconciliation.',
      };
    }

    if (req.simulateOutcome === 'FAILURE_AFTER_PAYMENT') {
      return {
        supported: true,
        outcome: 'FAILED',
        providerBookingRef: null,
        pnrOrVoucherCode: null,
        ticketDetails: {},
        errorCode: 'SEAT_NO_LONGER_AVAILABLE',
        errorMessage: 'Selected seat sold out at operator confirmation; automatic refund required.',
      };
    }

    const hash = crypto.createHash('sha256').update(req.idempotencyKey).digest('hex').slice(0, 6).toUpperCase();
    const pnr = `SBXBUS${hash}`;
    return {
      supported: true,
      outcome: 'CONFIRMED',
      providerBookingRef: `GDS-${pnr}`,
      pnrOrVoucherCode: pnr,
      ticketDetails: {
        pnr,
        ticketStatus: 'CONFIRMED_SANDBOX',
        boardingPassNote: 'Sandbox test e-ticket. Not valid for physical travel.',
        selectedSeats: req.payload['selectedSeats'] ?? ['L1'],
      },
    };
  }

  async getBooking(providerBookingRef: string) {
    return {
      supported: true as const,
      status: 'CONFIRMED',
      details: {
        providerBookingRef,
        mode: 'SANDBOX',
        checkedAt: new Date().toISOString(),
      },
    };
  }

  async cancelBooking(
    providerBookingRef: string,
    paidAmountMinor: number,
    reasonCode: string,
  ): Promise<ProviderCancelResult> {
    const feeMinor = Math.min(Math.round(paidAmountMinor * 0.1), 10000);
    const refundableMinor = Math.max(0, paidAmountMinor - feeMinor);
    return {
      supported: true,
      cancelled: true,
      providerCancelRef: `CXL-${providerBookingRef}-${Date.now().toString().slice(-4)}`,
      refundableAmountMinor: refundableMinor,
      cancellationFeeMinor: feeMinor,
      currency: 'INR',
      message: `Bus ticket cancelled in sandbox (${reasonCode}). Refund of ₹${(refundableMinor / 100).toFixed(2)} approved by distributor.`,
    };
  }

  parseWebhook(payload: Record<string, unknown>): ProviderWebhookNormalized | NotSupportedResult {
    const externalEventId = String(payload['eventId'] ?? '');
    const eventType = String(payload['eventType'] ?? 'BOOKING_CONFIRMED') as ProviderWebhookNormalized['eventType'];
    const providerBookingRef = String(payload['providerBookingRef'] ?? '');
    const bookingId = payload['bookingId'] ? String(payload['bookingId']) : undefined;
    return {
      externalEventId,
      eventType,
      providerBookingRef,
      bookingId,
      metadata: payload,
    };
  }
}
