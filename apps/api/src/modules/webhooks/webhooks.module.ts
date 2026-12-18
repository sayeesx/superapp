import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Inject,
  Injectable,
  Module,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { assertValidBookingTransition } from '@sutra/contracts';
import crypto from 'crypto';
import type { RequestWithContext } from '../../common/auth.guard';
import { sha256Hex, verifyHmacSha256 } from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.module';
import { CashfreeGatewayService } from '../payments/cashfree.service';
import { PaymentsModule } from '../payments/payments.module';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

@Injectable()
export class WebhooksService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CashfreeGatewayService) private readonly cashfree: CashfreeGatewayService,
  ) {}

  async handlePaymentWebhook(
    gateway: string,
    headers: {
      razorpaySignature?: string;
      cashfreeSignature?: string;
      cashfreeTimestamp?: string;
    },
    payload: Record<string, unknown>,
    rawBodyStr: string | undefined,
    correlationId: string,
  ) {
    const normalizedGateway = gateway.trim().toLowerCase();
    const rawStr = rawBodyStr && rawBodyStr.length > 0 ? rawBodyStr : JSON.stringify(payload);

    if (normalizedGateway === 'cashfree' || normalizedGateway === 'cashfree_sandbox') {
      return this.handleCashfreeWebhook(
        normalizedGateway,
        headers.cashfreeSignature,
        headers.cashfreeTimestamp,
        payload,
        rawStr,
        correlationId,
      );
    }

    const secret = process.env['RAZORPAY_WEBHOOK_SECRET'] || 'sutra_sandbox_razorpay_webhook_secret';
    const verified = Boolean(
      headers.razorpaySignature && verifyHmacSha256(rawStr, headers.razorpaySignature, secret),
    );

    if (!verified) {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Payment webhook HMAC signature verification failed.',
        retryable: false,
      });
    }

    const externalEventId = String(payload['eventId'] || payload['id'] || '');
    const eventType = String(payload['event'] || 'payment.captured');
    if (!externalEventId) {
      throw new BadRequestException({ code: 'MISSING_EVENT_ID', message: 'Webhook eventId is required.' });
    }

    // Deduplicate webhook delivery
    const existing = await this.prisma.webhookEvent.findUnique({
      where: { gatewayCode_externalEventId: { gatewayCode: normalizedGateway, externalEventId } },
    });
    if (existing) {
      return { acknowledged: true, deduplicated: true, eventId: externalEventId };
    }

    const eventRecord = await this.prisma.webhookEvent.create({
      data: {
        gatewayCode: normalizedGateway,
        externalEventId,
        eventType,
        signatureVerified: true,
        payloadHash: sha256Hex(rawStr),
        processingStatus: 'PROCESSING',
      },
    });

    // Idempotent refund completion webhook handling
    if (eventType === 'refund.processed' && payload['refundId']) {
      const refundId = String(payload['refundId']);
      await this.completeRefundIdempotently(refundId, normalizedGateway, correlationId);
    }

    await this.prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: { processingStatus: 'PROCESSED', processedAt: new Date() },
    });

    return { acknowledged: true, deduplicated: false, eventId: externalEventId };
  }

  private async handleCashfreeWebhook(
    gatewayCode: string,
    signature: string | undefined,
    timestamp: string | undefined,
    payload: Record<string, unknown>,
    rawStr: string,
    correlationId: string,
  ) {
    const verification = this.cashfree.verifyWebhookSignature(rawStr, signature, timestamp);
    if (!verification.valid) {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: verification.reason || 'Cashfree webhook signature verification failed.',
        retryable: false,
      });
    }

    const eventType = String(payload['type'] || 'UNKNOWN_EVENT');
    const eventTime = String(payload['event_time'] || timestamp || '');
    const data = asRecord(payload['data']);
    const order = asRecord(data['order']);
    const paymentObj = asRecord(data['payment']);
    const refundObj = asRecord(data['refund']);

    const orderId = String(order['order_id'] || refundObj['order_id'] || '');
    const cfPaymentId = paymentObj['cf_payment_id'] ? String(paymentObj['cf_payment_id']) : '';
    const cfRefundId = refundObj['cf_refund_id'] ? String(refundObj['cf_refund_id']) : '';

    const externalEventId =
      String(payload['event_id'] || '') ||
      `${eventType}:${cfRefundId || cfPaymentId || orderId || sha256Hex(rawStr).slice(0, 16)}:${eventTime}`;

    const existing = await this.prisma.webhookEvent.findUnique({
      where: { gatewayCode_externalEventId: { gatewayCode, externalEventId } },
    });
    if (existing) {
      return { acknowledged: true, deduplicated: true, eventId: externalEventId };
    }

    const eventRecord = await this.prisma.webhookEvent.create({
      data: {
        gatewayCode,
        externalEventId,
        eventType,
        signatureVerified: true,
        payloadHash: sha256Hex(rawStr),
        processingStatus: 'PROCESSING',
      },
    });

    if (
      (eventType === 'PAYMENT_FAILED_WEBHOOK' || eventType === 'PAYMENT_USER_DROPPED_WEBHOOK') &&
      orderId
    ) {
      const payment = await this.prisma.payment.findUnique({
        where: { gatewayOrderRef: orderId },
        include: { booking: true },
      });
      if (payment && payment.status === 'CREATED') {
        await this.prisma.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: 'FAILED',
              ...(cfPaymentId ? { gatewayPaymentRef: cfPaymentId } : {}),
            },
          });
          if (payment.booking.status === 'PAYMENT_PENDING') {
            assertValidBookingTransition('PAYMENT_PENDING', 'PAYMENT_FAILED');
            await tx.booking.update({
              where: { id: payment.booking.id },
              data: { status: 'PAYMENT_FAILED' },
            });
            await tx.bookingEvent.create({
              data: {
                bookingId: payment.booking.id,
                eventType: `CASHFREE_${eventType}`,
                fromStatus: 'PAYMENT_PENDING',
                toStatus: 'PAYMENT_FAILED',
                actorType: 'PAYMENT_GATEWAY',
                source: gatewayCode,
                correlationId,
                metadataRedactedJson: { paymentId: payment.id, externalEventId },
              },
            });
          }
        });
      }
    } else if (eventType === 'PAYMENT_SUCCESS_WEBHOOK' && orderId) {
      // Record gateway reference idempotently if not yet captured (booking confirmation still runs via verify/reconciliation)
      const payment = await this.prisma.payment.findUnique({
        where: { gatewayOrderRef: orderId },
      });
      if (payment && payment.status === 'CREATED' && cfPaymentId) {
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: 'AUTHORIZED',
            gatewayPaymentRef: cfPaymentId,
          },
        });
      }
    } else if (eventType === 'REFUND_STATUS_WEBHOOK') {
      const refundStatus = String(refundObj['refund_status'] || '').toUpperCase();
      if (refundStatus === 'SUCCESS') {
        const refund = cfRefundId
          ? await this.prisma.refund.findFirst({ where: { providerRefundRef: cfRefundId } })
          : orderId
            ? await this.prisma.refund.findFirst({
                where: { payment: { gatewayOrderRef: orderId } },
                orderBy: { createdAt: 'desc' },
              })
            : null;
        if (refund) {
          await this.completeRefundIdempotently(refund.id, gatewayCode, correlationId);
        }
      }
    }

    await this.prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: { processingStatus: 'PROCESSED', processedAt: new Date() },
    });

    return { acknowledged: true, deduplicated: false, eventId: externalEventId, eventType };
  }

  private async completeRefundIdempotently(
    refundId: string,
    gateway: string,
    correlationId: string,
  ) {
    const refund = await this.prisma.refund.findUnique({
      where: { id: refundId },
      include: { booking: true },
    });
    if (refund && refund.status !== 'COMPLETED') {
      await this.prisma.$transaction(async (tx) => {
        await tx.refund.update({ where: { id: refund.id }, data: { status: 'COMPLETED' } });
        await tx.payment.update({ where: { id: refund.paymentId }, data: { status: 'REFUNDED' } });
        if (refund.booking.status === 'REFUND_PENDING') {
          assertValidBookingTransition('REFUND_PENDING', 'REFUNDED');
          await tx.booking.update({ where: { id: refund.bookingId }, data: { status: 'REFUNDED' } });
          await tx.bookingEvent.create({
            data: {
              bookingId: refund.bookingId,
              eventType: 'REFUND_COMPLETED_WEBHOOK',
              fromStatus: 'REFUND_PENDING',
              toStatus: 'REFUNDED',
              actorType: 'PAYMENT_GATEWAY',
              source: gateway,
              correlationId,
              metadataRedactedJson: { refundId: refund.id },
            },
          });
        }
      });
    }
  }

  async handleProviderWebhook(
    providerCode: string,
    signature: string | undefined,
    payload: Record<string, unknown>,
    correlationId: string,
  ) {
    const provider = await this.prisma.provider.findUnique({ where: { code: providerCode } });
    if (!provider) {
      throw new BadRequestException({ code: 'UNKNOWN_PROVIDER', message: `Unknown provider ${providerCode}` });
    }

    const secret = process.env['PROVIDER_WEBHOOK_SECRET'] || 'sutra_sandbox_provider_webhook_hmac_secret';
    const rawStr = JSON.stringify(payload);
    const verified = Boolean(signature && verifyHmacSha256(rawStr, signature, secret));
    if (!verified) {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Provider webhook signature verification failed.',
        retryable: false,
      });
    }

    const externalEventId = String(payload['eventId'] || '');
    const eventType = String(payload['eventType'] || '');
    if (!externalEventId) {
      throw new BadRequestException({ code: 'MISSING_EVENT_ID', message: 'Provider eventId required.' });
    }

    const existing = await this.prisma.webhookEvent.findUnique({
      where: { providerId_externalEventId: { providerId: provider.id, externalEventId } },
    });
    if (existing) {
      return { acknowledged: true, deduplicated: true, eventId: externalEventId };
    }

    const record = await this.prisma.webhookEvent.create({
      data: {
        providerId: provider.id,
        externalEventId,
        eventType,
        signatureVerified: true,
        payloadHash: sha256Hex(rawStr),
        processingStatus: 'PROCESSING',
      },
    });

    // Reconcile booking asynchronously confirmed via provider callback
    const bookingId = payload['bookingId'] ? String(payload['bookingId']) : undefined;
    if (bookingId && eventType === 'BOOKING_CONFIRMED') {
      const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
      if (booking && (booking.status === 'PENDING_RECONCILIATION' || booking.status === 'PROVIDER_PENDING')) {
        assertValidBookingTransition(booking.status, 'CONFIRMED');
        await this.prisma.$transaction(async (tx) => {
          await tx.booking.update({
            where: { id: booking.id },
            data: {
              status: 'CONFIRMED',
              providerBookingRef: String(payload['providerBookingRef'] || `WH-${booking.clientReference}`),
              pnrOrVoucherCode: String(payload['pnrOrVoucherCode'] || `WHPNR-${booking.id.slice(0, 5).toUpperCase()}`),
              confirmedAt: new Date(),
            },
          });
          await tx.bookingEvent.create({
            data: {
              bookingId: booking.id,
              eventType: 'PROVIDER_WEBHOOK_CONFIRMED',
              fromStatus: booking.status,
              toStatus: 'CONFIRMED',
              actorType: 'PROVIDER',
              source: providerCode,
              correlationId,
              metadataRedactedJson: { externalEventId },
            },
          });
        });
      }
    }

    await this.prisma.webhookEvent.update({
      where: { id: record.id },
      data: { processingStatus: 'PROCESSED', processedAt: new Date() },
    });

    return { acknowledged: true, deduplicated: false, eventId: externalEventId };
  }
}

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(@Inject(WebhooksService) private readonly webhooksService: WebhooksService) {}

  @Post('payments/:gateway')
  paymentWebhook(
    @Req() req: RequestWithContext,
    @Param('gateway') gateway: string,
    @Headers('x-razorpay-signature') razorpaySignature: string | undefined,
    @Headers('x-webhook-signature') cashfreeSignature: string | undefined,
    @Headers('x-webhook-timestamp') cashfreeTimestamp: string | undefined,
    @Body() payload: Record<string, unknown>,
  ) {
    return this.webhooksService.handlePaymentWebhook(
      gateway,
      { razorpaySignature, cashfreeSignature, cashfreeTimestamp },
      payload,
      req.rawBody?.toString('utf8'),
      req.requestId || crypto.randomUUID(),
    );
  }

  @Post('providers/:providerCode')
  providerWebhook(
    @Req() req: RequestWithContext,
    @Param('providerCode') providerCode: string,
    @Headers('x-provider-signature') signature: string | undefined,
    @Body() payload: Record<string, unknown>,
  ) {
    return this.webhooksService.handleProviderWebhook(
      providerCode,
      signature,
      payload,
      req.requestId || crypto.randomUUID(),
    );
  }
}

@Module({
  imports: [PaymentsModule],
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule {}
