import { describe, expect, it } from 'vitest';
import { ComparisonEngine, createDefaultProviderAdapters, BusDistributorSandboxAdapter } from './index';

describe('ComparisonEngine & Provider SDK', () => {
  it('excludes non-permitted providers (Uber, Ola) from comparative ranking and surfaces them as externalHandoffs', async () => {
    const adapters = createDefaultProviderAdapters();
    const engine = new ComparisonEngine();
    const result = await engine.execute(
      adapters,
      {
        categoryCode: 'mobility',
        origin: { name: 'MG Road, Kochi' },
        destination: { name: 'Cochin International Airport' },
        passengers: 1,
        vehiclePreference: 'ALL',
      },
      'CHEAPEST',
    );

    expect(result.comparableQuotes.length).toBeGreaterThan(0);
    expect(result.comparableQuotes.every((q) => q.allowsCompetitiveComparison)).toBe(true);
    expect(result.comparableQuotes.some((q) => q.providerCode === 'uber_india')).toBe(false);
    expect(result.comparableQuotes.some((q) => q.providerCode === 'ola_cabs')).toBe(false);

    // Cheapest sorting verified
    for (let i = 1; i < result.comparableQuotes.length; i++) {
      expect(result.comparableQuotes[i]!.amountMinor).toBeGreaterThanOrEqual(
        result.comparableQuotes[i - 1]!.amountMinor,
      );
    }

    // Uber & Ola must be present as external handoffs
    const handoffCodes = result.externalHandoffs.map((h) => h.providerCode);
    expect(handoffCodes).toContain('uber_india');
    expect(handoffCodes).toContain('ola_cabs');

    // Rapido must be reported as UNAVAILABLE
    const rapidoReport = result.providerReports.find((r) => r.providerCode === 'rapido_india');
    expect(rapidoReport?.status).toBe('UNAVAILABLE');
  });

  it('sorts mobility quotes by fastest pickup ETA when requested', async () => {
    const adapters = createDefaultProviderAdapters();
    const engine = new ComparisonEngine();
    const result = await engine.execute(
      adapters,
      {
        categoryCode: 'mobility',
        origin: { name: 'Indiranagar' },
        destination: { name: 'Koramangala' },
        passengers: 1,
      },
      'FASTEST_PICKUP',
    );

    for (let i = 1; i < result.comparableQuotes.length; i++) {
      expect(result.comparableQuotes[i]!.pickupEtaMinutes ?? 9999).toBeGreaterThanOrEqual(
        result.comparableQuotes[i - 1]!.pickupEtaMinutes ?? 9999,
      );
    }
  });

  it('detects quote expiry and dynamic price change during bus sandbox revalidation', async () => {
    const bus = new BusDistributorSandboxAdapter();
    const expiredQuotes = await bus.search({
      categoryCode: 'travel_bus',
      origin: { name: 'Kozhikode' },
      destination: { name: 'Kochi' },
      passengers: 1,
      simulateFailureMode: 'QUOTE_EXPIRED',
    });
    const expCheck = await bus.revalidateQuote(expiredQuotes[0]!);
    expect(expCheck.valid).toBe(false);
    expect(expCheck.expired).toBe(true);

    const priceChangeQuotes = await bus.search({
      categoryCode: 'travel_bus',
      origin: { name: 'Kozhikode' },
      destination: { name: 'Kochi' },
      passengers: 1,
      simulateFailureMode: 'PRICE_CHANGE',
    });
    const priceCheck = await bus.revalidateQuote(priceChangeQuotes[0]!);
    expect(priceCheck.valid).toBe(true);
    expect(priceCheck.priceChanged).toBe(true);
    expect(priceCheck.currentAmountMinor).toBeGreaterThan(priceCheck.previousAmountMinor);
  });

  it('returns typed NotSupported for DEEPLINK booking attempts', async () => {
    const adapters = createDefaultProviderAdapters();
    const uber = adapters.find((a) => a.descriptor.code === 'uber_india')!;
    const res = await uber.createBooking({
      bookingId: 'b1',
      idempotencyKey: 'k1',
      providerQuoteRef: 'q1',
      amountMinor: 10000,
      currency: 'INR',
      contactName: 'Test',
      contactPhone: '+919876543210',
      payload: {},
    });
    expect(res.supported).toBe(false);
  });

  it('returns 5 Indian carriers with honest DEMO mode and Low/Medium/High server-side date fare scaling for flights', async () => {
    const adapters = createDefaultProviderAdapters();
    const engine = new ComparisonEngine();

    const lowDay = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BLR (Bengaluru)' },
        date: '2026-12-17', // Thu -> LOW demand
        passengers: 1,
      },
      'CHEAPEST',
    );

    const mediumDay = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BLR (Bengaluru)' },
        date: '2026-12-18', // Fri -> MEDIUM demand
        passengers: 1,
      },
      'CHEAPEST',
    );

    const highDay = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BLR (Bengaluru)' },
        date: '2026-12-19', // Sat -> HIGH demand
        passengers: 1,
      },
      'CHEAPEST',
    );

    expect(lowDay.comparableQuotes).toHaveLength(5);
    const carriers = lowDay.comparableQuotes.map((q) => String(q.metadata['airlineName']));
    expect(carriers).toEqual(
      expect.arrayContaining(['IndiGo', 'Air India', 'Akasa Air', 'Air India Express', 'SpiceJet']),
    );
    expect(lowDay.comparableQuotes.every((q) => q.mode === 'DEMO')).toBe(true);

    // Every quote and fare breakdown line must be exact whole rupees (multiple of 100 paise) and sum to amountMinor
    for (const batch of [lowDay, mediumDay, highDay]) {
      for (const q of batch.comparableQuotes) {
        expect(q.amountMinor % 100).toBe(0);
        for (const line of q.fareBreakdown) {
          expect(line.amountMinor % 100).toBe(0);
        }
        const breakdownSum = q.fareBreakdown.reduce((sum, line) => sum + line.amountMinor, 0);
        expect(breakdownSum).toBe(q.amountMinor);
      }
    }

    // Low < Medium < High date fare ordering enforced server-side
    expect(lowDay.comparableQuotes[0]!.amountMinor).toBeLessThan(mediumDay.comparableQuotes[0]!.amountMinor);
    expect(mediumDay.comparableQuotes[0]!.amountMinor).toBeLessThan(highDay.comparableQuotes[0]!.amountMinor);

    // Date calendar metadata must match exact whole-rupee cheapest quote fare & Low/Medium/High tier for every searched date
    const lowCalendar = lowDay.comparableQuotes[0]!.metadata['dateFares'] as Array<{
      iso: string;
      fareMinor: number;
      level: string;
    }>;
    expect(Array.isArray(lowCalendar)).toBe(true);
    expect(lowCalendar.length).toBe(10);
    expect(lowCalendar.every((d) => d.fareMinor % 100 === 0)).toBe(true);
    expect(lowCalendar.find((d) => d.iso === '2026-12-17')).toEqual({
      iso: '2026-12-17',
      fareMinor: lowDay.comparableQuotes[0]!.amountMinor,
      level: 'LOW',
    });
    expect(lowCalendar.find((d) => d.iso === '2026-12-18')).toEqual({
      iso: '2026-12-18',
      fareMinor: mediumDay.comparableQuotes[0]!.amountMinor,
      level: 'MEDIUM',
    });
    expect(lowCalendar.find((d) => d.iso === '2026-12-19')).toEqual({
      iso: '2026-12-19',
      fareMinor: highDay.comparableQuotes[0]!.amountMinor,
      level: 'HIGH',
    });
    expect(lowCalendar.find((d) => d.iso === '2026-12-24')?.level).toBe('MEDIUM');
    expect(lowCalendar.find((d) => d.iso === '2026-12-25')?.level).toBe('HIGH');

    // Holiday Christmas Day (25 Dec) search matches HIGH calendar entry exactly
    const xmasDay = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BLR (Bengaluru)' },
        date: '2026-12-25',
        passengers: 1,
      },
      'CHEAPEST',
    );
    expect(xmasDay.comparableQuotes[0]!.metadata['fareLevel']).toBe('HIGH');
    expect(xmasDay.comparableQuotes[0]!.amountMinor % 100).toBe(0);
    expect(xmasDay.comparableQuotes[0]!.amountMinor).toBe(
      lowCalendar.find((d) => d.iso === '2026-12-25')?.fareMinor,
    );

    // Route distance, cabin class, and round-trip returnDate all scale server-side fares & durations honestly in whole rupees
    const longTrunk = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'DEL (New Delhi)' },
        date: '2026-12-17',
        passengers: 1,
      },
      'CHEAPEST',
    );
    expect(longTrunk.comparableQuotes.every((q) => q.amountMinor % 100 === 0)).toBe(true);
    expect(longTrunk.comparableQuotes[0]!.amountMinor).toBeGreaterThan(lowDay.comparableQuotes[0]!.amountMinor);
    expect(longTrunk.comparableQuotes[0]!.estimatedDurationMinutes).toBeGreaterThan(
      lowDay.comparableQuotes[0]!.estimatedDurationMinutes ?? 0,
    );

    const businessReturn = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BLR (Bengaluru)' },
        date: '2026-12-17',
        returnDate: '2026-12-20',
        query: 'Business',
        passengers: 1,
      },
      'CHEAPEST',
    );
    expect(businessReturn.comparableQuotes[0]!.vehicleOrProductClass).toBe('BUSINESS');
    expect(businessReturn.comparableQuotes[0]!.metadata['tripType']).toBe('ROUND_TRIP');
    expect(businessReturn.comparableQuotes.every((q) => q.amountMinor % 100 === 0)).toBe(true);
    expect(
      (
        businessReturn.comparableQuotes[0]!.metadata['dateFares'] as Array<{
          fareMinor: number;
        }>
      ).every((d) => d.fareMinor % 100 === 0),
    ).toBe(true);
    expect(businessReturn.comparableQuotes[0]!.amountMinor).toBeGreaterThan(
      lowDay.comparableQuotes[0]!.amountMinor * 3,
    );

    // Exact whole-rupee calendar parity across all 10 December 2026 dates for COK -> BLR
    expect(lowCalendar).toEqual([
      { iso: '2026-12-17', fareMinor: 349100, level: 'LOW' },
      { iso: '2026-12-18', fareMinor: 392700, level: 'MEDIUM' },
      { iso: '2026-12-19', fareMinor: 451000, level: 'HIGH' },
      { iso: '2026-12-20', fareMinor: 461800, level: 'HIGH' },
      { iso: '2026-12-21', fareMinor: 392700, level: 'MEDIUM' },
      { iso: '2026-12-22', fareMinor: 349100, level: 'LOW' },
      { iso: '2026-12-23', fareMinor: 356400, level: 'LOW' },
      { iso: '2026-12-24', fareMinor: 407300, level: 'MEDIUM' },
      { iso: '2026-12-25', fareMinor: 480100, level: 'HIGH' },
      { iso: '2026-12-26', fareMinor: 458200, level: 'HIGH' },
    ]);

    // Quick deal routes (BOM -> DEL IndiGo, COK -> BOM Air India) remain exact whole-rupee parity
    const bomDel = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'BOM (Mumbai)' },
        destination: { name: 'DEL (New Delhi)' },
        date: '2026-12-17',
        passengers: 1,
      },
      'CHEAPEST',
    );
    expect(bomDel.comparableQuotes.every((q) => q.amountMinor % 100 === 0)).toBe(true);
    expect(
      bomDel.comparableQuotes.find((q) => q.metadata['airlineName'] === 'IndiGo')?.amountMinor,
    ).toBe(521100);

    const cokBom = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BOM (Mumbai)' },
        date: '2026-12-17',
        passengers: 1,
      },
      'CHEAPEST',
    );
    expect(cokBom.comparableQuotes.every((q) => q.amountMinor % 100 === 0)).toBe(true);
    expect(
      cokBom.comparableQuotes.find((q) => q.metadata['airlineName'] === 'Air India')?.amountMinor,
    ).toBe(647900);

    // Malformed date edge case, 2-passenger scaling, and non-finite passenger safety
    const edgeCase = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BLR (Bengaluru)' },
        date: 'not-a-date',
        passengers: 2,
      },
      'CHEAPEST',
    );
    expect(edgeCase.comparableQuotes).toHaveLength(5);
    expect(edgeCase.comparableQuotes.every((q) => q.amountMinor % 100 === 0)).toBe(true);
    expect(edgeCase.comparableQuotes[0]!.amountMinor).toBeGreaterThan(lowDay.comparableQuotes[0]!.amountMinor);

    const nonFinitePax = await engine.execute(
      adapters,
      {
        categoryCode: 'travel_flight',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BLR (Bengaluru)' },
        date: '2026-12-17',
        passengers: Number.POSITIVE_INFINITY,
      },
      'CHEAPEST',
    );
    expect(nonFinitePax.comparableQuotes[0]!.amountMinor).toBe(349100);
    expect(nonFinitePax.comparableQuotes[0]!.metadata['passengers']).toBe(1);
  });
});
