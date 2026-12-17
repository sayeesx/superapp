import 'dotenv/config';
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import crypto from 'crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module';
import {
  computeHmacSha256,
  decryptSensitivePayload,
  encryptSensitivePayload,
  redactSensitiveData,
} from './common/crypto.util';
import { StandardExceptionFilter } from './common/http.util';

describe('Sutra API — End-to-End Integration & Failure Tests', () => {
  let app: INestApplication;
  let customerToken = '';
  let secondUserToken = '';
  let adminToken = '';

  async function loginPhone(phoneE164: string, displayName?: string): Promise<string> {
    await request(app.getHttpServer())
      .post('/v1/auth/otp/request')
      .send({ phoneE164 })
      .expect(201);
    const verify = await request(app.getHttpServer())
      .post('/v1/auth/otp/verify')
      .send({ phoneE164, otpCode: '123456', displayName })
      .expect(201);
    return verify.body.accessToken as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    app.useGlobalFilters(new StandardExceptionFilter());
    await app.init();

    customerToken = await loginPhone('+919876543210');
    secondUserToken = await loginPhone('+919811112222', 'Meera Pillai');
    adminToken = await loginPhone('+919900000001');
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('encrypts sensitive booking payloads with AES-256-GCM and redacts secrets/PII', () => {
    const secretObj = { contactName: 'Arjun', contactPhone: '+919876543210', seat: 'L1' };
    const enc = encryptSensitivePayload(secretObj);
    expect(enc.startsWith('v1:')).toBe(true);
    expect(enc).not.toContain('+919876543210');
    expect(decryptSensitivePayload(enc)).toEqual(secretObj);

    const redacted = redactSensitiveData({
      contactPhone: '+919876543210',
      gatewaySignature: 'deadbeef',
      safeField: 'INR',
    }) as Record<string, unknown>;
    expect(redacted['contactPhone']).toBe('[REDACTED]');
    expect(redacted['gatewaySignature']).toBe('[REDACTED]');
    expect(redacted['safeField']).toBe('INR');
  });

  it('returns healthy status and honest provider modes', async () => {
    const health = await request(app.getHttpServer()).get('/v1/health').expect(200);
    expect(health.body.status).toBe('ok');

    const providers = await request(app.getHttpServer()).get('/v1/providers').expect(200);
    const uber = providers.body.find((p: { code: string }) => p.code === 'uber_india');
    const bus = providers.body.find((p: { code: string }) => p.code === 'bus_distributor_sbx');
    expect(uber.mode).toBe('DEEPLINK');
    expect(bus.mode).toBe('SANDBOX');
  });

  it('enforces terms-compliant ride comparison (excludes Uber/Ola from comparableQuotes)', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/searches')
      .send({
        categoryCode: 'mobility',
        origin: { name: 'MG Road, Kochi' },
        destination: { name: 'Cochin International Airport' },
        passengers: 1,
        sortBy: 'CHEAPEST',
      })
      .expect(201);

    expect(res.body.comparableQuotes.length).toBeGreaterThan(0);
    expect(
      res.body.comparableQuotes.every((q: { allowsCompetitiveComparison: boolean }) => q.allowsCompetitiveComparison),
    ).toBe(true);
    expect(
      res.body.externalHandoffs.some((q: { providerCode: string }) => q.providerCode === 'uber_india'),
    ).toBe(true);
  });

  it('completes full Bus Sandbox vertical slice with idempotency, signature validation, confirmation, and cancellation refund', async () => {
    // 1. Search
    const search = await request(app.getHttpServer())
      .post('/v1/searches')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: 'travel_bus',
        origin: { name: 'Kozhikode' },
        destination: { name: 'Kochi' },
        passengers: 1,
      })
      .expect(201);

    const quote = search.body.comparableQuotes[0];
    expect(quote.mode).toBe('SANDBOX');

    // 2. Revalidate quote
    const reval = await request(app.getHttpServer())
      .post(`/v1/quotes/${quote.id}/revalidate`)
      .expect(201);
    expect(reval.body.valid).toBe(true);

    // 3. Create booking with Idempotency-Key
    const idemKey = `idem-bus-${crypto.randomUUID()}`;
    const bookingRes = await request(app.getHttpServer())
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        quoteId: quote.id,
        contactName: 'Arjun Menon',
        contactPhone: '+919876543210',
        selectedSeats: ['L1'],
      })
      .expect(201);

    expect(bookingRes.body.idempotentReplay).toBe(false);
    expect(bookingRes.body.booking.status).toBe('PAYMENT_PENDING');
    const bookingId = bookingRes.body.booking.id as string;

    // 4. Duplicate request returns same booking safely
    const dupRes = await request(app.getHttpServer())
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        quoteId: quote.id,
        contactName: 'Arjun Menon',
        contactPhone: '+919876543210',
      })
      .expect(201);
    expect(dupRes.body.idempotentReplay).toBe(true);
    expect(dupRes.body.booking.id).toBe(bookingId);

    // 5. Object-level auth: User B cannot view User A's booking
    await request(app.getHttpServer())
      .get(`/v1/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${secondUserToken}`)
      .expect(403);

    // 6. Create payment intent
    const intent = await request(app.getHttpServer())
      .post(`/v1/bookings/${bookingId}/payment-intent`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    // 7. Forged signature MUST be rejected
    await request(app.getHttpServer())
      .post('/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        paymentId: intent.body.paymentId,
        gatewayOrderRef: intent.body.gatewayOrderRef,
        gatewayPaymentRef: 'pay_forged_12345',
        gatewaySignature: '0000000000000000000000000000000000000000000000000000000000000000',
      })
      .expect(400);

    // 8. Valid sandbox gateway authorization + server verification -> CONFIRMED
    const authSim = await request(app.getHttpServer())
      .post(`/v1/payments/${intent.body.paymentId}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ outcome: 'CAPTURED' })
      .expect(201);

    const verified = await request(app.getHttpServer())
      .post('/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(authSim.body)
      .expect(201);

    expect(verified.body.bookingStatus).toBe('CONFIRMED');
    expect(verified.body.pnrOrVoucherCode).toMatch(/^SBXBUS/);

    // 9. Admin cannot silently alter a CONFIRMED booking via reconcile
    await request(app.getHttpServer())
      .post(`/v1/admin/bookings/${bookingId}/reconcile`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ resolution: 'TRIGGER_REFUND' })
      .expect(400);

    // 10. Cancel confirmed booking -> REFUND_PENDING + Refund created
    const cancel = await request(app.getHttpServer())
      .post(`/v1/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reasonCode: 'CHANGE_OF_PLANS' })
      .expect(201);
    expect(cancel.body.cancelled).toBe(true);
    expect(cancel.body.booking.status).toBe('REFUND_PENDING');
    expect(cancel.body.refund.amountMinor).toBeGreaterThan(0);
  });

  it('rejects expired quotes, detects price changes, and handles payment-success + provider-failure with auto refund', async () => {
    // Expired quote test
    const expSearch = await request(app.getHttpServer())
      .post('/v1/searches')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: 'travel_bus',
        origin: { name: 'Kozhikode' },
        destination: { name: 'Kochi' },
        passengers: 1,
        simulateFailureMode: 'QUOTE_EXPIRED',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `idem-exp-${crypto.randomUUID()}`)
      .send({
        quoteId: expSearch.body.comparableQuotes[0].id,
        contactName: 'Arjun Menon',
        contactPhone: '+919876543210',
      })
      .expect(409);

    // Payment success + Provider failure -> NEVER CONFIRMED, auto REFUND_PENDING
    const search = await request(app.getHttpServer())
      .post('/v1/searches')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: 'travel_bus',
        origin: { name: 'Bengaluru' },
        destination: { name: 'Kochi' },
        passengers: 1,
        simulateFailureMode: 'PRICE_CHANGE',
      })
      .expect(201);

    const quote = search.body.comparableQuotes[0];
    const booking = await request(app.getHttpServer())
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `idem-fail-${crypto.randomUUID()}`)
      .send({
        quoteId: quote.id,
        contactName: 'Arjun Menon',
        contactPhone: '+919876543210',
        simulateProviderOutcome: 'FAILURE_AFTER_PAYMENT',
      })
      .expect(201);

    // Price change detected during booking creation
    expect(booking.body.priceChanged).toBe(true);
    expect(booking.body.booking.amountMinor).toBe(quote.amountMinor + 5000);

    const intent = await request(app.getHttpServer())
      .post(`/v1/bookings/${booking.body.booking.id}/payment-intent`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    const authSim = await request(app.getHttpServer())
      .post(`/v1/payments/${intent.body.paymentId}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ outcome: 'CAPTURED' })
      .expect(201);

    const result = await request(app.getHttpServer())
      .post('/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(authSim.body)
      .expect(201);

    expect(result.body.bookingStatus).toBe('REFUND_PENDING');
    expect(result.body.refundId).toBeTruthy();
  });

  it('handles provider timeout -> PENDING_RECONCILIATION -> signed provider webhook -> duplicate webhook dedupe', async () => {
    const search = await request(app.getHttpServer())
      .post('/v1/searches')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ categoryCode: 'travel_bus', origin: { name: 'Kochi' }, destination: { name: 'Chennai' }, passengers: 1 })
      .expect(201);

    const booking = await request(app.getHttpServer())
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `idem-to-${crypto.randomUUID()}`)
      .send({
        quoteId: search.body.comparableQuotes[0].id,
        contactName: 'Arjun Menon',
        contactPhone: '+919876543210',
        simulateProviderOutcome: 'TIMEOUT',
      })
      .expect(201);

    const intent = await request(app.getHttpServer())
      .post(`/v1/bookings/${booking.body.booking.id}/payment-intent`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    const authSim = await request(app.getHttpServer())
      .post(`/v1/payments/${intent.body.paymentId}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ outcome: 'CAPTURED' })
      .expect(201);

    const verify = await request(app.getHttpServer())
      .post('/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(authSim.body)
      .expect(201);
    expect(verify.body.bookingStatus).toBe('PENDING_RECONCILIATION');

    const webhookPayload = {
      eventId: `evt-${crypto.randomUUID()}`,
      eventType: 'BOOKING_CONFIRMED',
      bookingId: booking.body.booking.id,
      providerBookingRef: 'GDS-ASYNC-001',
      pnrOrVoucherCode: 'ASYNCPNR1',
    };
    const secret = process.env['PROVIDER_WEBHOOK_SECRET'] || 'sutra_sandbox_provider_webhook_hmac_secret';
    const sig = computeHmacSha256(JSON.stringify(webhookPayload), secret);

    // Invalid signature rejected
    await request(app.getHttpServer())
      .post('/v1/webhooks/providers/bus_distributor_sbx')
      .set('x-provider-signature', 'invalid-sig')
      .send(webhookPayload)
      .expect(400);

    // Valid webhook processed
    const wh1 = await request(app.getHttpServer())
      .post('/v1/webhooks/providers/bus_distributor_sbx')
      .set('x-provider-signature', sig)
      .send(webhookPayload)
      .expect(201);
    expect(wh1.body.deduplicated).toBe(false);

    // Duplicate webhook deduplicated cleanly
    const wh2 = await request(app.getHttpServer())
      .post('/v1/webhooks/providers/bus_distributor_sbx')
      .set('x-provider-signature', sig)
      .send(webhookPayload)
      .expect(201);
    expect(wh2.body.deduplicated).toBe(true);
  });

  it('enforces Admin RBAC and records immutable audit logs', async () => {
    // Customer blocked from Admin endpoints
    await request(app.getHttpServer())
      .get('/v1/admin/overview')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    // Admin allowed
    const overview = await request(app.getHttpServer())
      .get('/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(overview.body.metrics.totalBookings).toBeGreaterThan(0);

    // Toggle flag -> audit log entry created
    await request(app.getHttpServer())
      .post('/v1/admin/feature-flags')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ key: 'entertainment_demo_enabled', enabled: true })
      .expect(201);

    const logs = await request(app.getHttpServer())
      .get('/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(logs.body.some((l: { action: string }) => l.action === 'FEATURE_FLAG_UPDATED')).toBe(true);
  });

  it('persists whole-rupee server-authoritative flight bookings with exact Passbook amount parity', async () => {
    const search = await request(app.getHttpServer())
      .post('/v1/searches')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        categoryCode: 'travel_flight',
        query: 'Economy',
        origin: { name: 'COK (Kochi)' },
        destination: { name: 'BLR (Bengaluru)' },
        date: '2026-12-17',
        passengers: 1,
      })
      .expect(201);

    const quotes = search.body.comparableQuotes as Array<{
      id: string;
      amountMinor: number;
      mode: string;
      fareBreakdown: Array<{ amountMinor: number }>;
      metadata: { dateFares?: Array<{ iso: string; fareMinor: number; level: string }> };
    }>;
    expect(quotes).toHaveLength(5);
    for (const q of quotes) {
      expect(q.mode).toBe('DEMO');
      expect(q.amountMinor % 100).toBe(0);
      expect(q.fareBreakdown.every((line) => line.amountMinor % 100 === 0)).toBe(true);
      expect(q.fareBreakdown.reduce((sum, line) => sum + line.amountMinor, 0)).toBe(q.amountMinor);
    }

    const cheapest = quotes[0]!;
    expect(cheapest.amountMinor).toBe(349100);
    expect(cheapest.metadata.dateFares?.find((d) => d.iso === '2026-12-17')).toEqual({
      iso: '2026-12-17',
      fareMinor: 349100,
      level: 'LOW',
    });

    const bookingRes = await request(app.getHttpServer())
      .post('/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `idem-flt-${crypto.randomUUID()}`)
      .send({
        quoteId: cheapest.id,
        contactName: 'Arjun Menon',
        contactPhone: '+919876543210',
        selectedSeats: ['14A'],
      })
      .expect(201);

    expect(bookingRes.body.booking.amountMinor).toBe(349100);
    const bookingId = bookingRes.body.booking.id as string;

    const intent = await request(app.getHttpServer())
      .post(`/v1/bookings/${bookingId}/payment-intent`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);
    expect(intent.body.amountMinor).toBe(349100);

    const authSim = await request(app.getHttpServer())
      .post(`/v1/payments/${intent.body.paymentId}/sandbox-authorize`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ outcome: 'CAPTURED' })
      .expect(201);

    const verified = await request(app.getHttpServer())
      .post('/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(authSim.body)
      .expect(201);
    expect(verified.body.bookingStatus).toBe('CONFIRMED');
    expect(verified.body.pnrOrVoucherCode).toBeTruthy();

    const passbook = await request(app.getHttpServer())
      .get('/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const savedFlight = (passbook.body as Array<{ id: string; status: string; amountMinor: number }>).find(
      (b) => b.id === bookingId,
    );
    expect(savedFlight).toBeDefined();
    expect(savedFlight?.status).toBe('CONFIRMED');
    expect(savedFlight?.amountMinor).toBe(cheapest.amountMinor);
  });
});
