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

@Injectable()
export class WebhooksService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async handlePaymentWebhook(
    gateway: string,
    signature: string | undefined,
    payload: Record<string, unknown>,
    correlationId: string,
  ) {
    const secret = process.env['RAZORPAY_WEBHOOK_SECRET'] || 'sutra_sandbox_razorpay_webhook_secret';
    const rawStr = JSON.stringify(payload);
    const verified = Boolean(signature && verifyHmacSha256(rawStr, signature, secret));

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
      where: { gatewayCode_externalEventId: { gatewayCode: gateway, externalEventId } },
    });
    if (existing) {
      return { acknowledged: true, deduplicated: true, eventId: externalEventId };
    }

    const eventRecord = await this.prisma.webhookEvent.create({
      data: {
        gatewayCode: gateway,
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

    await this.prisma.webhookEvent.update({
      where: { id: eventRecord.id },
      data: { processingStatus: 'PROCESSED', processedAt: new Date() },
    });

    return { acknowledged: true, deduplicated: false, eventId: externalEventId };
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
    @Headers('x-razorpay-signature') signature: string | undefined,
    @Body() payload: Record<string, unknown>,
  ) {
    return this.webhooksService.handlePaymentWebhook(
      gateway,
      signature,
      payload,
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
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule {}
