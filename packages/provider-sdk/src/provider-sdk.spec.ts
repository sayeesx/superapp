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
});
