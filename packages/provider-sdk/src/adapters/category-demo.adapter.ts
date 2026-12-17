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

export type FlightFareLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface FlightDateFarePreview {
  iso: string;
  fareMinor: number;
  level: FlightFareLevel;
}

const FLIGHT_DATE_CALENDAR_ISOS = [
  '2026-12-17',
  '2026-12-18',
  '2026-12-19',
  '2026-12-20',
  '2026-12-21',
  '2026-12-22',
  '2026-12-23',
  '2026-12-24',
  '2026-12-25',
  '2026-12-26',
] as const;

function extractIataCode(place: string): string {
  const match = place.toUpperCase().match(/\b([A-Z]{3})\b/);
  return match?.[1] ?? 'COK';
}

function getDomesticRouteProfile(originCode: string, destCode: string): {
  routeFactor: number;
  durationOffsetMin: number;
} {
  if (originCode === destCode) {
    return { routeFactor: 1.0, durationOffsetMin: 0 };
  }
  const pair = [originCode, destCode].sort().join('-');
  const shortHops = new Set([
    'BLR-COK',
    'BLR-MAA',
    'COK-MAA',
    'BLR-CCJ',
    'CCJ-COK',
    'BOM-GOI',
    'BLR-HYD',
    'BLR-GOI',
    'HYD-MAA',
  ]);
  const mediumHops = new Set([
    'COK-HYD',
    'COK-GOI',
    'BLR-BOM',
    'BOM-HYD',
    'BOM-MAA',
    'BOM-CCJ',
    'DEL-HYD',
    'CCJ-MAA',
    'CCJ-GOI',
  ]);
  const trunkHops = new Set(['BOM-COK', 'BOM-DEL', 'DEL-GOI', 'GOI-HYD', 'CCJ-HYD', 'GOI-MAA']);
  const longHops = new Set(['COK-DEL', 'BLR-DEL', 'DEL-MAA', 'CCJ-DEL']);

  if (shortHops.has(pair)) return { routeFactor: 1.0, durationOffsetMin: 0 };
  if (mediumHops.has(pair)) return { routeFactor: 1.24, durationOffsetMin: 35 };
  if (trunkHops.has(pair)) return { routeFactor: 1.38, durationOffsetMin: 50 };
  if (longHops.has(pair)) return { routeFactor: 1.72, durationOffsetMin: 100 };
  return { routeFactor: 1.18, durationOffsetMin: 25 };
}

export function getFlightDateDemandProfile(isoDate?: string): {
  multiplier: number;
  level: FlightFareLevel;
} {
  if (!isoDate) {
    return { multiplier: 0.96, level: 'LOW' };
  }
  const mmdd = isoDate.slice(5, 10);
  if (mmdd === '12-25') return { multiplier: 1.32, level: 'HIGH' };
  if (mmdd === '12-26' || mmdd === '12-31' || mmdd === '01-01') {
    return { multiplier: 1.26, level: 'HIGH' };
  }
  if (mmdd === '12-24') return { multiplier: 1.12, level: 'MEDIUM' };

  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return { multiplier: 0.96, level: 'LOW' };
  }
  const dow = parsed.getUTCDay();
  if (dow === 0) return { multiplier: 1.27, level: 'HIGH' };
  if (dow === 6) return { multiplier: 1.24, level: 'HIGH' };
  if (dow === 5 || dow === 1) return { multiplier: 1.08, level: 'MEDIUM' };
  if (dow === 3) return { multiplier: 0.98, level: 'LOW' };
  return { multiplier: 0.96, level: 'LOW' };
}

function getCabinProfile(query?: string): {
  code: 'ECONOMY' | 'PREM_ECO' | 'BUSINESS';
  label: string;
  multiplier: number;
  cabinBag: string;
  checkBag: string;
} {
  const lower = (query ?? '').toLowerCase();
  if (lower.includes('business')) {
    return { code: 'BUSINESS', label: 'Business', multiplier: 2.15, cabinBag: '12 kg', checkBag: '30 kg' };
  }
  if (lower.includes('prem')) {
    return { code: 'PREM_ECO', label: 'Prem Eco', multiplier: 1.38, cabinBag: '7 kg', checkBag: '20 kg' };
  }
  return { code: 'ECONOMY', label: 'Economy', multiplier: 1.0, cabinBag: '7 kg', checkBag: '15 kg' };
}

function computeArrivalClock(depClock: string, durationMin: number): string {
  const [hhStr, mmStr] = depClock.split(':');
  const startTotal = Number(hhStr || 0) * 60 + Number(mmStr || 0);
  const endTotal = (startTotal + durationMin) % (24 * 60);
  const hh = String(Math.floor(endTotal / 60)).padStart(2, '0');
  const mm = String(endTotal % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function computeFlightFareParts(
  baseCarrierMinor: number,
  routeFactor: number,
  dateMultiplier: number,
  cabinMultiplier: number,
  tripMultiplier: number,
  passengers: number,
): { baseMinor: number; taxMinor: number; totalMinor: number } {
  const safePassengers = Number.isFinite(passengers) ? Math.max(1, Math.round(passengers)) : 1;
  const perPaxBase =
    Math.round(
      (baseCarrierMinor * routeFactor * dateMultiplier * cabinMultiplier * tripMultiplier) / 100,
    ) * 100;
  const baseMinor = perPaxBase * safePassengers;
  const taxMinor = Math.round((baseMinor * 0.14) / 100) * 100;
  return { baseMinor, taxMinor, totalMinor: baseMinor + taxMinor };
}

/**
 * Deterministic DEMO adapters for Public Transit, Flights, Food, Entertainment, and Shopping.
 * All clearly declare mode: 'DEMO' and never claim live inventory.
 */
export class CategoryDemoAdapter implements ProviderAdapter {
  constructor(public readonly descriptor: ProviderDescriptor) {}

  async search(input: CreateSearchDto): Promise<NormalizedProviderQuote[]> {
    const now = new Date();
    const cat = input.categoryCode;

    if (cat === 'public_transit') {
      const origin = input.origin?.name?.trim() || 'Aluva Metro';
      const dest = input.destination?.name?.trim() || 'MG Road Metro';
      return [
        {
          providerCode: this.descriptor.code,
          providerName: this.descriptor.displayName,
          providerQuoteRef: `METRO-DEMO-SJT-${now.getTime().toString().slice(-5)}`,
          mode: 'DEMO',
          allowsCompetitiveComparison: false,
          supportsHostedCheckout: true,
          title: `Single Journey QR Ticket • ${origin} → ${dest}`,
          subtitle: 'Kochi Metro ONDC Transit (Demo) • Valid 120 mins',
          vehicleOrProductClass: 'METRO_QR_SINGLE',
          amountMinor: 4000,
          currency: 'INR',
          fareType: 'UPFRONT',
          pickupEtaMinutes: 6,
          estimatedDurationMinutes: 28,
          availabilityStatus: 'AVAILABLE',
          quotedAt: now,
          expiresAt: addMinutes(now, 30),
          fareBreakdown: [{ code: 'METRO_FARE', label: 'Single Journey Metro QR Fare', amountMinor: 4000, currency: 'INR' }],
          cancellationPolicy: 'Unused QR ticket refundable within 30 mins in demo mode.',
          fulfilmentOwner: this.descriptor.fulfilmentOwner,
          deepLinkUrl: null,
          metadata: { origin, destination: dest, line: 'Blue Line (Demo)' },
        },
        {
          providerCode: this.descriptor.code,
          providerName: this.descriptor.displayName,
          providerQuoteRef: `METRO-DEMO-DAY-${now.getTime().toString().slice(-5)}`,
          mode: 'DEMO',
          allowsCompetitiveComparison: false,
          supportsHostedCheckout: true,
          title: 'Unlimited Day Transit Pass (Metro + Feeder)',
          subtitle: 'Kochi Metro + Water Metro Integrated Demo Pass',
          vehicleOrProductClass: 'TRANSIT_DAY_PASS',
          amountMinor: 12000,
          currency: 'INR',
          fareType: 'UPFRONT',
          pickupEtaMinutes: 5,
          estimatedDurationMinutes: null,
          availabilityStatus: 'AVAILABLE',
          quotedAt: now,
          expiresAt: addMinutes(now, 30),
          fareBreakdown: [{ code: 'DAY_PASS', label: 'All-day transit pass (Demo)', amountMinor: 12000, currency: 'INR' }],
          cancellationPolicy: 'Non-refundable once activated.',
          fulfilmentOwner: this.descriptor.fulfilmentOwner,
          deepLinkUrl: null,
          metadata: { passType: 'DAY_UNLIMITED' },
        },
      ];
    }

    if (cat === 'travel_flight') {
      const origin = input.origin?.name?.trim() || 'COK (Kochi)';
      const dest = input.destination?.name?.trim() || 'BLR (Bengaluru)';
      const originCode = extractIataCode(origin);
      const destCode = extractIataCode(dest);
      const passengers = Number.isFinite(input.passengers)
        ? Math.max(1, Math.round(input.passengers))
        : 1;
      const isRoundTrip = Boolean(input.returnDate);
      const tripMultiplier = isRoundTrip ? 1.92 : 1.0;

      const routeProfile = getDomesticRouteProfile(originCode, destCode);
      const demandProfile = getFlightDateDemandProfile(input.date);
      const cabinProfile = getCabinProfile(input.query);

      const flights = [
        { code: 'QP-1304', airline: 'Akasa Air', dep: '06:20', baseDur: 70, base: 319000, stops: 'Non-stop', offer: 'Flat ₹350 off with SUTRAFLY' },
        { code: '6E-412', airline: 'IndiGo', dep: '07:10', baseDur: 75, base: 345000, stops: 'Non-stop', offer: 'Zero Convenience Fee (Demo)' },
        { code: 'IX-1422', airline: 'Air India Express', dep: '10:35', baseDur: 80, base: 332000, stops: 'Non-stop', offer: 'Free Gourmair Snack Combo' },
        { code: 'AI-508', airline: 'Air India', dep: '13:45', baseDur: 80, base: 429000, stops: 'Non-stop', offer: 'Complimentary Hot Meal + 15kg' },
        { code: 'SG-714', airline: 'SpiceJet', dep: '19:15', baseDur: 85, base: 358000, stops: 'Non-stop', offer: 'Flat ₹300 off with SUTRAFLY' },
      ];

      const cheapestCarrierBase = Math.min(...flights.map((f) => f.base));
      const dateFares: FlightDateFarePreview[] = FLIGHT_DATE_CALENDAR_ISOS.map((iso) => {
        const dp = getFlightDateDemandProfile(iso);
        const fare = computeFlightFareParts(
          cheapestCarrierBase,
          routeProfile.routeFactor,
          dp.multiplier,
          cabinProfile.multiplier,
          tripMultiplier,
          passengers,
        );
        return { iso, fareMinor: fare.totalMinor, level: dp.level };
      });

      return flights.map((f) => {
        const dur = f.baseDur + routeProfile.durationOffsetMin;
        const arr = computeArrivalClock(f.dep, dur);
        const { baseMinor, taxMinor, totalMinor } = computeFlightFareParts(
          f.base,
          routeProfile.routeFactor,
          demandProfile.multiplier,
          cabinProfile.multiplier,
          tripMultiplier,
          passengers,
        );
        return {
          providerCode: this.descriptor.code,
          providerName: this.descriptor.displayName,
          providerQuoteRef: `FLT-DEMO-${f.code}-${originCode}-${destCode}-${cabinProfile.code}-${isRoundTrip ? 'RT' : 'OW'}-${passengers}`,
          mode: 'DEMO',
          allowsCompetitiveComparison: true,
          supportsHostedCheckout: true,
          title: `${f.airline} (Demo Fixture) • ${f.code}`,
          subtitle: `${origin} → ${dest} • ${f.dep} – ${arr} • ${f.stops}${isRoundTrip ? ' • Round Trip' : ''}`,
          vehicleOrProductClass: cabinProfile.code,
          amountMinor: totalMinor,
          currency: 'INR',
          fareType: 'UPFRONT',
          pickupEtaMinutes: null,
          estimatedDurationMinutes: dur,
          availabilityStatus: 'AVAILABLE',
          quotedAt: now,
          expiresAt: addMinutes(now, 10),
          fareBreakdown: [
            {
              code: 'AIR_BASE',
              label: `${cabinProfile.label} ${isRoundTrip ? 'return ' : ''}base fare (${passengers} pax)`,
              amountMinor: baseMinor,
              currency: 'INR',
            },
            { code: 'AIR_TAX', label: 'Airport UDF, PSF & GST', amountMinor: taxMinor, currency: 'INR' },
          ],
          cancellationPolicy: 'Demo airline fare rules: ₹3,000 airline fee up to 4h before departure.',
          fulfilmentOwner: this.descriptor.fulfilmentOwner,
          deepLinkUrl: null,
          metadata: {
            flightNo: f.code,
            airlineName: f.airline,
            origin,
            destination: dest,
            departure: f.dep,
            arrival: arr,
            stops: f.stops,
            passengers,
            cabin: cabinProfile.label,
            tripType: isRoundTrip ? 'ROUND_TRIP' : 'ONE_WAY',
            returnDate: input.returnDate ?? null,
            fareLevel: demandProfile.level,
            dateFares,
            offerText: f.offer,
            cabinBag: cabinProfile.cabinBag,
            checkBag: cabinProfile.checkBag,
          },
        };
      });
    }

    if (cat === 'food') {
      const cuisineFilter = input.cuisine?.toLowerCase();
      const restaurants = [
        {
          id: 'paragon-demo',
          name: 'Malabar Spice Kitchen (Demo)',
          cuisine: 'Biryani, Kerala, South Indian',
          area: 'Kozhikode / Kochi',
          etaMin: 28,
          rating: 4.7,
          minMinor: 29900,
          menu: [
            { itemId: 'm1', name: 'Malabar Chicken Dum Biryani', priceMinor: 28000, veg: false, customizable: true, addons: ['Extra Boiled Egg (+₹20)', 'Raita & Pickle (+₹15)'] },
            { itemId: 'm2', name: 'Appam & Vegetable Stew', priceMinor: 19000, veg: true, customizable: false, addons: [] },
            { itemId: 'm3', name: 'Sulaimani Spiced Tea', priceMinor: 6000, veg: true, customizable: false, addons: [] },
          ],
        },
        {
          id: 'truffle-demo',
          name: 'Dakhini Tiffin & Filter Coffee (Demo)',
          cuisine: 'South Indian, Breakfast, Coffee',
          area: 'Indiranagar, Bengaluru',
          etaMin: 22,
          rating: 4.6,
          minMinor: 18500,
          menu: [
            { itemId: 'd1', name: 'Ghee Podi Masala Dosa', priceMinor: 14500, veg: true, customizable: true, addons: ['Extra Ghee (+₹25)', 'Sambar Dip (+₹15)'] },
            { itemId: 'd2', name: 'Thatte Idli (2 pcs)', priceMinor: 9500, veg: true, customizable: false, addons: [] },
            { itemId: 'd3', name: 'Kumbakonam Degree Coffee', priceMinor: 6500, veg: true, customizable: false, addons: [] },
          ],
        },
        {
          id: 'fresh-basket-demo',
          name: 'FreshKart Daily Groceries (Demo)',
          cuisine: 'Groceries, Quick Commerce',
          area: '15-min Neighbourhood Hub',
          etaMin: 16,
          rating: 4.5,
          minMinor: 24000,
          menu: [
            { itemId: 'g1', name: 'Organic Farm Produce Basket', priceMinor: 24000, veg: true, customizable: false, addons: [] },
            { itemId: 'g2', name: 'A2 Milk (1L) & Sourdough Combo', priceMinor: 19500, veg: true, customizable: false, addons: [] },
          ],
        },
      ].filter((r) => !cuisineFilter || r.cuisine.toLowerCase().includes(cuisineFilter) || r.name.toLowerCase().includes(cuisineFilter));

      return restaurants.map((r) => {
        const deliveryMinor = 3500;
        const gstMinor = Math.round(r.minMinor * 0.05);
        return {
          providerCode: this.descriptor.code,
          providerName: this.descriptor.displayName,
          providerQuoteRef: `FOOD-DEMO-${r.id}`,
          mode: 'DEMO',
          allowsCompetitiveComparison: true,
          supportsHostedCheckout: true,
          title: r.name,
          subtitle: `${r.cuisine} • ${r.area} • ${r.etaMin} mins`,
          vehicleOrProductClass: 'FOOD_DELIVERY',
          amountMinor: r.minMinor + deliveryMinor + gstMinor,
          currency: 'INR',
          fareType: 'ESTIMATED',
          pickupEtaMinutes: r.etaMin,
          estimatedDurationMinutes: r.etaMin,
          availabilityStatus: 'AVAILABLE',
          quotedAt: now,
          expiresAt: addMinutes(now, 30),
          fareBreakdown: [
            { code: 'ITEM_SUBTOTAL', label: 'Sample basket subtotal', amountMinor: r.minMinor, currency: 'INR' },
            { code: 'DELIVERY_FEE', label: 'Delivery partner fee', amountMinor: deliveryMinor, currency: 'INR' },
            { code: 'GST', label: 'Restaurant GST (5%)', amountMinor: gstMinor, currency: 'INR' },
          ],
          cancellationPolicy: 'Free cancellation within 60 seconds before kitchen preparation begins.',
          fulfilmentOwner: this.descriptor.fulfilmentOwner,
          deepLinkUrl: null,
          metadata: { restaurantId: r.id, cuisine: r.cuisine, area: r.area, rating: r.rating, menu: r.menu },
        };
      });
    }

    if (cat === 'entertainment') {
      const shows = [
        {
          id: 'mov-1',
          title: 'Manjummel Echoes (Malayalam • U/A)',
          venue: 'Lulu Cineplex IMAX, Kochi',
          times: ['14:15', '17:40', '21:05'],
          baseMinor: 28000,
          type: 'MOVIE',
        },
        {
          id: 'mov-2',
          title: 'Deccan Horizon (Hindi • 4K Atmos)',
          venue: 'Orion Grand Cinema, Bengaluru',
          times: ['13:00', '16:30', '20:15'],
          baseMinor: 32000,
          type: 'MOVIE',
        },
        {
          id: 'evt-1',
          title: 'Thaikkudam Acoustic Live Tour',
          venue: 'Bolgatty Palace Amphitheatre, Kochi',
          times: ['19:00'],
          baseMinor: 99900,
          type: 'LIVE_EVENT',
        },
      ];
      return shows.map((s) => {
        const fee = 3500;
        return {
          providerCode: this.descriptor.code,
          providerName: this.descriptor.displayName,
          providerQuoteRef: `ENT-DEMO-${s.id}`,
          mode: 'DEMO',
          allowsCompetitiveComparison: false,
          supportsHostedCheckout: true,
          title: s.title,
          subtitle: `${s.venue} • Shows: ${s.times.join(', ')}`,
          vehicleOrProductClass: s.type,
          amountMinor: s.baseMinor + fee,
          currency: 'INR',
          fareType: 'UPFRONT',
          pickupEtaMinutes: null,
          estimatedDurationMinutes: 155,
          availabilityStatus: 'AVAILABLE',
          quotedAt: now,
          expiresAt: addMinutes(now, 15),
          fareBreakdown: [
            { code: 'TICKET', label: 'Ticket price (1 seat)', amountMinor: s.baseMinor, currency: 'INR' },
            { code: 'BOOKING_FEE', label: 'Convenience fee incl. GST', amountMinor: fee, currency: 'INR' },
          ],
          cancellationPolicy: 'Cancellable up to 2 hours before showtime (70% refund) in demo fixture.',
          fulfilmentOwner: this.descriptor.fulfilmentOwner,
          deepLinkUrl: null,
          metadata: { venue: s.venue, showtimes: s.times, eventType: s.type, seats: ['F4', 'F5', 'F6', 'G7', 'G8', 'H3', 'H4'] },
        };
      });
    }

    // shopping
    const deals = [
      { id: 'shp-1', title: 'Noise Airwave ANC Headphones', merchant: 'Croma / Partner Deal (Demo)', priceMinor: 249900, mrpMinor: 499900, cat: 'Electronics' },
      { id: 'shp-2', title: 'Handloom Cotton Kurta Set', merchant: 'FabCraft Direct (Demo)', priceMinor: 169900, mrpMinor: 249900, cat: 'Fashion' },
      { id: 'shp-3', title: 'Travel Cabin Backpack 35L', merchant: 'WildTrack Deals (Demo)', priceMinor: 219900, mrpMinor: 349900, cat: 'Travel Gear' },
    ];
    return deals.map((d) => ({
      providerCode: this.descriptor.code,
      providerName: this.descriptor.displayName,
      providerQuoteRef: `SHOP-DEMO-${d.id}`,
      mode: 'DEMO',
      allowsCompetitiveComparison: true,
      supportsHostedCheckout: true,
      title: d.title,
      subtitle: `${d.merchant} • ${d.cat}`,
      vehicleOrProductClass: d.cat,
      amountMinor: d.priceMinor,
      currency: 'INR',
      fareType: 'UPFRONT',
      pickupEtaMinutes: null,
      estimatedDurationMinutes: null,
      availabilityStatus: 'AVAILABLE',
      quotedAt: now,
      expiresAt: addMinutes(now, 60),
      fareBreakdown: [{ code: 'ITEM_PRICE', label: 'Offer price (incl. GST)', amountMinor: d.priceMinor, currency: 'INR' }],
      cancellationPolicy: '7-day return policy in demo merchant fixture.',
      fulfilmentOwner: this.descriptor.fulfilmentOwner,
      deepLinkUrl: null,
      metadata: { merchant: d.merchant, mrpMinor: d.mrpMinor, category: d.cat },
    }));
  }

  async revalidateQuote(quote: {
    providerQuoteRef: string;
    amountMinor: number;
    expiresAt: Date;
    fareBreakdown: NormalizedProviderQuote['fareBreakdown'];
  }): Promise<RevalidationResult> {
    const expired = quote.expiresAt.getTime() <= Date.now();
    return {
      supported: true,
      valid: !expired,
      expired,
      priceChanged: false,
      previousAmountMinor: quote.amountMinor,
      currentAmountMinor: quote.amountMinor,
      currency: 'INR',
      fareBreakdown: quote.fareBreakdown,
      expiresAt: addMinutes(new Date(), 15),
      message: expired ? 'Demo quote expired.' : 'Demo quote verified.',
    };
  }

  async createBooking(req: ProviderBookingRequest): Promise<ProviderBookingResult> {
    return {
      supported: true,
      outcome: 'CONFIRMED',
      providerBookingRef: `DEMO-${this.descriptor.code.slice(0, 6).toUpperCase()}-${req.bookingId.slice(0, 6).toUpperCase()}`,
      pnrOrVoucherCode: `DM${req.bookingId.slice(0, 6).toUpperCase()}`,
      ticketDetails: {
        notice: 'Demo booking confirmation (non-live).',
        payloadSummary: req.payload,
      },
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
      message: 'Demo booking cancelled with full simulated refund.',
    };
  }
}
