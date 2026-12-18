import { BadGatewayException, Injectable } from '@nestjs/common';
import crypto from 'crypto';
import { loadMonorepoEnv } from '../../common/env.util';

loadMonorepoEnv();

export type CashfreeEnvironment = 'SANDBOX' | 'PRODUCTION';

export interface CashfreeCreateOrderInput {
  orderId: string;
  amountMinor: number;
  currency: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  orderNote?: string;
  returnUrl?: string;
  notifyUrl?: string;
  idempotencyKey?: string;
}

export interface CashfreeOrderResponse {
  cf_order_id: string;
  order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: 'ACTIVE' | 'PAID' | 'EXPIRED' | 'TERMINATED' | string;
  payment_session_id: string;
  order_expiry_time?: string;
}

export interface CashfreePaymentAttempt {
  cf_payment_id: string | number;
  order_id: string;
  payment_status: 'SUCCESS' | 'NOT_ATTEMPTED' | 'FAILED' | 'USER_DROPPED' | 'VOID' | 'CANCELLED' | 'PENDING' | string;
  payment_amount: number;
  payment_currency: string;
  payment_message?: string;
  bank_reference?: string | null;
  payment_group?: string | null;
  payment_method?: Record<string, unknown> | null;
  payment_time?: string;
}

export interface CashfreeRefundResponse {
  cf_payment_id: string | number;
  cf_refund_id: string;
  order_id: string;
  refund_id: string;
  refund_amount: number;
  refund_currency: string;
  refund_status: 'SUCCESS' | 'PENDING' | 'CANCELLED' | 'ONHOLD' | string;
  status_description?: string;
}

export type CashfreeVerificationResult =
  | {
      status: 'PAID';
      cfOrderId: string;
      cfPaymentId: string;
      paidAmountMinor: number;
      currency: string;
      paymentGroup?: string;
      bankReference?: string;
    }
  | {
      status: 'PENDING';
      orderStatus: string;
      cfPaymentId?: string;
      reason: string;
    }
  | {
      status: 'FAILED';
      orderStatus: string;
      cfPaymentId?: string;
      reason: string;
    }
  | {
      status: 'AMOUNT_MISMATCH';
      orderStatus: string;
      cfPaymentId?: string;
      reason: string;
    };

export interface CashfreeWebhookVerification {
  valid: boolean;
  reason?: string;
}

function normalizeCashfreePhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return '9876543210';
}

function minorToMajorAmount(amountMinor: number): number {
  return Number((Math.trunc(amountMinor) / 100).toFixed(2));
}

function majorToMinorAmount(amountMajor: number): number {
  return Math.round(amountMajor * 100);
}

@Injectable()
export class CashfreeGatewayService {
  getEnvironment(): CashfreeEnvironment {
    const raw = (process.env['CASHFREE_ENV'] || 'SANDBOX').trim().toUpperCase();
    return raw === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX';
  }

  getApiVersion(): string {
    return (process.env['CASHFREE_API_VERSION'] || '2025-01-01').trim();
  }

  getBaseUrl(): string {
    return this.getEnvironment() === 'PRODUCTION'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';
  }

  private getAppId(): string {
    return (process.env['CASHFREE_APP_ID'] || '').trim();
  }

  private getSecretKey(): string {
    return (process.env['CASHFREE_SECRET_KEY'] || '').trim();
  }

  private getWebhookSecret(): string {
    return (process.env['CASHFREE_WEBHOOK_SECRET'] || process.env['CASHFREE_SECRET_KEY'] || '').trim();
  }

  isConfigured(): boolean {
    return this.getAppId().length > 0 && this.getSecretKey().length > 0;
  }

  private buildHeaders(idempotencyKey?: string): Record<string, string> {
    const appId = this.getAppId();
    const secretKey = this.getSecretKey();
    if (!appId || !secretKey) {
      throw new BadGatewayException({
        code: 'CASHFREE_NOT_CONFIGURED',
        message: 'Cashfree gateway credentials are not configured on the server.',
        retryable: false,
      });
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-api-version': this.getApiVersion(),
      'x-client-id': appId,
      'x-client-secret': secretKey,
    };
    if (idempotencyKey) {
      headers['x-idempotency-key'] = idempotencyKey;
    }
    return headers;
  }

  private async requestJson<T>(
    path: string,
    options: { method: 'GET' | 'POST'; body?: unknown; idempotencyKey?: string },
  ): Promise<T> {
    const url = `${this.getBaseUrl()}${path}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: options.method,
        headers: this.buildHeaders(options.idempotencyKey),
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: AbortSignal.timeout(12_000),
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Network error';
      throw new BadGatewayException({
        code: 'CASHFREE_NETWORK_ERROR',
        message: `Unable to reach Cashfree Payment Gateway (${this.getEnvironment()}): ${detail}`,
        retryable: true,
      });
    }

    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }

    if (!res.ok) {
      const gatewayMessage =
        typeof parsed['message'] === 'string'
          ? parsed['message']
          : `Cashfree returned HTTP ${res.status}`;
      const gatewayCode =
        typeof parsed['code'] === 'string' ? parsed['code'] : `HTTP_${res.status}`;
      throw new BadGatewayException({
        code: 'CASHFREE_API_ERROR',
        message: `Cashfree gateway error (${gatewayCode}): ${gatewayMessage}`,
        retryable: res.status >= 500 || res.status === 429,
      });
    }

    return parsed as unknown as T;
  }

  async createOrder(input: CashfreeCreateOrderInput): Promise<CashfreeOrderResponse> {
    const majorAmount = minorToMajorAmount(input.amountMinor);
    if (!Number.isFinite(majorAmount) || majorAmount < 1) {
      throw new BadGatewayException({
        code: 'CASHFREE_INVALID_AMOUNT',
        message: 'Order amount must be at least ₹1.00 for Cashfree checkout.',
        retryable: false,
      });
    }

    const orderMeta: Record<string, string> = {};
    if (input.returnUrl) orderMeta['return_url'] = input.returnUrl;
    if (input.notifyUrl) orderMeta['notify_url'] = input.notifyUrl;

    const payload: Record<string, unknown> = {
      order_id: input.orderId,
      order_amount: majorAmount,
      order_currency: input.currency.trim().toUpperCase(),
      customer_details: {
        customer_id: input.customerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'sutra_customer',
        customer_name: input.customerName.trim().slice(0, 80) || 'Sutra Customer',
        customer_phone: normalizeCashfreePhone(input.customerPhone),
        customer_email: input.customerEmail?.trim() || 'customer@sutra.in',
      },
      order_note: input.orderNote?.slice(0, 200) || 'Sutra Super App Booking',
    };

    if (Object.keys(orderMeta).length > 0) {
      payload['order_meta'] = orderMeta;
    }

    return this.requestJson<CashfreeOrderResponse>('/orders', {
      method: 'POST',
      body: payload,
      idempotencyKey: input.idempotencyKey,
    });
  }

  async fetchOrder(orderId: string): Promise<CashfreeOrderResponse> {
    return this.requestJson<CashfreeOrderResponse>(
      `/orders/${encodeURIComponent(orderId)}`,
      { method: 'GET' },
    );
  }

  async fetchOrderPayments(orderId: string): Promise<CashfreePaymentAttempt[]> {
    const result = await this.requestJson<CashfreePaymentAttempt[] | Record<string, unknown>>(
      `/orders/${encodeURIComponent(orderId)}/payments`,
      { method: 'GET' },
    );
    return Array.isArray(result) ? result : [];
  }

  /**
   * Authoritative server-to-server Cashfree order & payment verification.
   * NEVER trusts client-supplied SDK callbacks without querying Cashfree directly.
   */
  async verifyOrderPaidServerSide(
    orderId: string,
    expectedAmountMinor: number,
    expectedCurrency: string,
  ): Promise<CashfreeVerificationResult> {
    const [order, attempts] = await Promise.all([
      this.fetchOrder(orderId),
      this.fetchOrderPayments(orderId),
    ]);

    const orderStatus = String(order.order_status || '').toUpperCase();
    const orderAmountMinor = majorToMinorAmount(Number(order.order_amount));
    const orderCurrency = String(order.order_currency || 'INR').trim().toUpperCase();
    const expectedCurr = expectedCurrency.trim().toUpperCase();

    const successfulAttempt = attempts.find(
      (a) => String(a.payment_status || '').toUpperCase() === 'SUCCESS',
    );

    if (orderStatus === 'PAID') {
      if (Math.abs(orderAmountMinor - expectedAmountMinor) > 1 || orderCurrency !== expectedCurr) {
        return {
          status: 'AMOUNT_MISMATCH',
          orderStatus,
          cfPaymentId: successfulAttempt ? String(successfulAttempt.cf_payment_id) : undefined,
          reason: `Cashfree order amount (${orderAmountMinor} ${orderCurrency}) does not match server booking total (${expectedAmountMinor} ${expectedCurr}).`,
        };
      }

      const paidMinor = successfulAttempt
        ? majorToMinorAmount(Number(successfulAttempt.payment_amount))
        : orderAmountMinor;
      if (Math.abs(paidMinor - expectedAmountMinor) > 1) {
        return {
          status: 'AMOUNT_MISMATCH',
          orderStatus,
          cfPaymentId: successfulAttempt ? String(successfulAttempt.cf_payment_id) : undefined,
          reason: `Cashfree payment amount (${paidMinor}) does not match server booking total (${expectedAmountMinor}).`,
        };
      }

      return {
        status: 'PAID',
        cfOrderId: String(order.cf_order_id),
        cfPaymentId: successfulAttempt
          ? String(successfulAttempt.cf_payment_id)
          : `cf_${String(order.cf_order_id)}`,
        paidAmountMinor: paidMinor,
        currency: orderCurrency,
        paymentGroup: successfulAttempt?.payment_group ?? undefined,
        bankReference: successfulAttempt?.bank_reference ?? undefined,
      };
    }

    const latestAttempt = attempts[0];
    const latestStatus = String(latestAttempt?.payment_status || '').toUpperCase();

    if (
      orderStatus === 'EXPIRED' ||
      orderStatus === 'TERMINATED' ||
      latestStatus === 'FAILED' ||
      latestStatus === 'USER_DROPPED' ||
      latestStatus === 'CANCELLED'
    ) {
      return {
        status: 'FAILED',
        orderStatus,
        cfPaymentId: latestAttempt ? String(latestAttempt.cf_payment_id) : undefined,
        reason:
          latestAttempt?.payment_message ||
          `Cashfree payment was not completed (order: ${orderStatus}${latestStatus ? `, payment: ${latestStatus}` : ''}).`,
      };
    }

    return {
      status: 'PENDING',
      orderStatus,
      cfPaymentId: latestAttempt ? String(latestAttempt.cf_payment_id) : undefined,
      reason: `Payment is still ${latestStatus || orderStatus} at Cashfree. Please complete authorization or retry.`,
    };
  }

  async createRefund(input: {
    orderId: string;
    refundId: string;
    amountMinor: number;
    refundNote?: string;
    idempotencyKey?: string;
  }): Promise<CashfreeRefundResponse> {
    return this.requestJson<CashfreeRefundResponse>(
      `/orders/${encodeURIComponent(input.orderId)}/refunds`,
      {
        method: 'POST',
        idempotencyKey: input.idempotencyKey || input.refundId,
        body: {
          refund_amount: minorToMajorAmount(input.amountMinor),
          refund_id: input.refundId,
          refund_note: input.refundNote?.slice(0, 100) || 'Sutra Booking Refund',
          refund_speed: 'STANDARD',
        },
      },
    );
  }

  /**
   * Verifies Cashfree webhook HMAC-SHA256 signature per Cashfree docs:
   *   expected = base64(HMAC-SHA256(x-webhook-timestamp + rawBody, secret))
   * Includes constant-time comparison and optional replay protection window.
   */
  verifyWebhookSignature(
    rawBody: string,
    signature: string | undefined,
    timestamp: string | undefined,
    options: { secretOverride?: string; maxAgeSeconds?: number; nowMs?: number } = {},
  ): CashfreeWebhookVerification {
    const secret = (options.secretOverride ?? this.getWebhookSecret()).trim();
    if (!secret) {
      return { valid: false, reason: 'Cashfree webhook secret is not configured.' };
    }
    if (!signature || !timestamp) {
      return { valid: false, reason: 'Missing x-webhook-signature or x-webhook-timestamp header.' };
    }

    const trimmedTs = timestamp.trim();
    const numericTs = Number(trimmedTs);
    if (!Number.isFinite(numericTs) || numericTs <= 0) {
      return { valid: false, reason: 'Invalid x-webhook-timestamp header.' };
    }

    const maxAgeSeconds = options.maxAgeSeconds ?? 300;
    if (maxAgeSeconds > 0) {
      const nowMs = options.nowMs ?? Date.now();
      const tsMs = numericTs > 1_000_000_000_000 ? numericTs : numericTs * 1000;
      const ageSeconds = Math.abs(nowMs - tsMs) / 1000;
      if (ageSeconds > maxAgeSeconds) {
        return { valid: false, reason: 'Webhook timestamp outside allowed replay window.' };
      }
    }

    const signedPayload = `${trimmedTs}${rawBody}`;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(signedPayload, 'utf8')
      .digest('base64');

    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature.trim(), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: 'Cashfree webhook signature mismatch.' };
    }

    return { valid: true };
  }
}
