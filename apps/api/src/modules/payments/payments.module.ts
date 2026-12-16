import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { BookingStatus } from '@prisma/client';
import {
  assertValidBookingTransition,
  VerifyPaymentSchema,
  type VerifyPaymentDto,
} from '@sutra/contracts';
import crypto from 'crypto';
import { JwtAuthGuard, type AuthenticatedUser, type RequestWithContext } from '../../common/auth.guard';
import {
  computeHmacSha256,
  decryptSensitivePayload,
  verifyHmacSha256,
} from '../../common/crypto.util';
import { ZodValidationPipe } from '../../common/http.util';
import { PrismaService } from '../../prisma/prisma.module';
import { ProviderRegistryService } from '../providers/provider-registry.module';

function getRazorpaySecret(): string {
  return process.env['RAZORPAY_KEY_SECRET'] || 'sutra_sandbox_razorpay_secret_key_for_hmac_verification';
}

function getRazorpayKeyId(): string {
  return process.env['RAZORPAY_KEY_ID'] || 'rzp_test_sutra_sandbox_key';
}

@Injectable()
export class PaymentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ProviderRegistryService) private readonly registry: ProviderRegistryService,
  ) {}

  async createPaymentIntent(
    bookingId: string,
    user: AuthenticatedUser,
    idempotencyKey?: string,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { quote: true, provider: true },
    });
    if (!booking) {
      throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
    }
    if (booking.userId !== user.sub && user.role === 'CUSTOMER') {
      throw new ForbiddenException({ code: 'BOOKING_FORBIDDEN', message: 'Access denied.' });
    }
    if (booking.status !== 'PAYMENT_PENDING' && booking.status !== 'PAYMENT_FAILED') {
      throw new ConflictException({
        code: 'INVALID_BOOKING_STATE_FOR_PAYMENT',
        message: `Booking is currently ${booking.status} and cannot initiate payment.`,
        retryable: false,
      });
    }

    const key = idempotencyKey?.trim() || `pay-${booking.id}-${booking.amountMinor}`;
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey: key } });
    if (existing) {
      return {
        idempotentReplay: true,
        paymentId: existing.id,
        bookingId: existing.bookingId,
        gateway: existing.gateway,
        gatewayMode: process.env['RAZORPAY_MODE'] || 'SANDBOX',
        razorpayKeyId: getRazorpayKeyId(),
        gatewayOrderRef: existing.gatewayOrderRef,
        amountMinor: existing.amountMinor,
        currency: existing.currency.trim(),
        status: existing.status,
      };
    }

    const gatewayOrderRef = `order_sbx_${crypto.randomBytes(8).toString('hex')}`;
    const payment = await this.prisma.payment.create({
      data: {
        bookingId: booking.id,
        gateway: 'razorpay_sandbox',
        gatewayOrderRef,
        amountMinor: booking.amountMinor,
        currency: booking.currency.trim(),
        status: 'CREATED',
        idempotencyKey: key,
      },
    });

    return {
      idempotentReplay: false,
      paymentId: payment.id,
      bookingId: payment.bookingId,
      gateway: payment.gateway,
      gatewayMode: process.env['RAZORPAY_MODE'] || 'SANDBOX',
      razorpayKeyId: getRazorpayKeyId(),
      gatewayOrderRef: payment.gatewayOrderRef,
      amountMinor: payment.amountMinor,
      currency: payment.currency.trim(),
      status: payment.status,
      notice:
        'Test/Sandbox payment gateway active. No real money is charged; card/UPI credentials are never stored by Sutra.',
    };
  }

  /**
   * Sandbox-only gateway callback simulator.
   * Disabled in PRODUCTION. Lets the web/mobile test checkout modal produce a real HMAC-SHA256
   * gateway signature without ever exposing RAZORPAY_KEY_SECRET to client bundles.
   */
  async simulateSandboxGatewayCallback(
    paymentId: string,
    user: AuthenticatedUser,
    outcome: 'CAPTURED' | 'FAILED' = 'CAPTURED',
  ) {
    if (process.env['APP_ENV'] === 'PRODUCTION') {
      throw new ForbiddenException({
        code: 'SANDBOX_SIMULATOR_DISABLED',
        message: 'Payment simulator is disabled in production.',
      });
    }
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });
    if (!payment) throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: 'Payment not found' });
    if (payment.booking.userId !== user.sub && user.role === 'CUSTOMER') {
      throw new ForbiddenException({ code: 'PAYMENT_FORBIDDEN', message: 'Access denied' });
    }

    const gatewayPaymentRef = `pay_sbx_${crypto.randomBytes(8).toString('hex')}`;
    const gatewaySignature = computeHmacSha256(
      `${payment.gatewayOrderRef}|${gatewayPaymentRef}`,
      getRazorpaySecret(),
    );

    return {
      paymentId: payment.id,
      gatewayOrderRef: payment.gatewayOrderRef,
      gatewayPaymentRef,
      gatewaySignature,
      simulateGatewayStatus: outcome,
    };
  }

  /**
   * Server-side payment signature verification + provider booking confirmation orchestration.
   * NEVER marks a booking CONFIRMED based solely on payment success.
   */
  async verifyPaymentAndConfirmBooking(
    dto: VerifyPaymentDto,
    user: AuthenticatedUser,
    correlationId: string,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: dto.paymentId },
      include: {
        booking: {
          include: { provider: true, quote: true, category: true },
        },
      },
    });
    if (!payment) {
      throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: 'Payment record not found.' });
    }
    if (payment.booking.userId !== user.sub && user.role === 'CUSTOMER') {
      throw new ForbiddenException({ code: 'PAYMENT_FORBIDDEN', message: 'Access denied.' });
    }

    // Already verified idempotent replay
    if (payment.status === 'CAPTURED' && payment.booking.status === 'CONFIRMED') {
      return {
        verified: true,
        idempotentReplay: true,
        paymentStatus: payment.status,
        bookingStatus: payment.booking.status,
        bookingId: payment.booking.id,
        clientReference: payment.booking.clientReference,
        providerBookingRef: payment.booking.providerBookingRef,
        pnrOrVoucherCode: payment.booking.pnrOrVoucherCode,
      };
    }

    if (payment.gatewayOrderRef !== dto.gatewayOrderRef) {
      throw new BadRequestException({
        code: 'PAYMENT_ORDER_MISMATCH',
        message: 'Gateway order reference does not match server record.',
        retryable: false,
      });
    }

    // Handle simulated gateway decline
    if (dto.simulateGatewayStatus === 'FAILED') {
      await this.prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'FAILED', gatewayPaymentRef: dto.gatewayPaymentRef },
        });
        assertValidBookingTransition(payment.booking.status, 'PAYMENT_FAILED');
        await tx.booking.update({
          where: { id: payment.booking.id },
          data: { status: 'PAYMENT_FAILED' },
        });
        await tx.bookingEvent.create({
          data: {
            bookingId: payment.booking.id,
            eventType: 'PAYMENT_FAILED_AT_GATEWAY',
            fromStatus: payment.booking.status,
            toStatus: 'PAYMENT_FAILED',
            actorType: 'PAYMENT_GATEWAY',
            source: payment.gateway,
            correlationId,
            metadataRedactedJson: { paymentId: payment.id },
          },
        });
      });

      return {
        verified: false,
        paymentStatus: 'FAILED',
        bookingStatus: 'PAYMENT_FAILED',
        bookingId: payment.booking.id,
        message: 'Payment was declined by the gateway. You can safely retry payment.',
      };
    }

    // 1. Verify HMAC-SHA256 payment signature server-side
    const isValidSig = verifyHmacSha256(
      `${dto.gatewayOrderRef}|${dto.gatewayPaymentRef}`,
      dto.gatewaySignature,
      getRazorpaySecret(),
    );
    if (!isValidSig) {
      throw new BadRequestException({
        code: 'INVALID_PAYMENT_SIGNATURE',
        message: 'Payment signature verification failed. Booking will not be confirmed.',
        retryable: false,
      });
    }

    // 2. Capture payment and move booking PAYMENT_PENDING -> PROVIDER_PENDING (NEVER directly CONFIRMED)
    await this.prisma.$transaction(async (tx) => {
      const currentStatus = payment.booking.status;
      if (currentStatus === 'PAYMENT_FAILED') {
        assertValidBookingTransition('PAYMENT_FAILED', 'PAYMENT_PENDING');
      }
      assertValidBookingTransition('PAYMENT_PENDING', 'PROVIDER_PENDING');

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'CAPTURED',
          gatewayPaymentRef: dto.gatewayPaymentRef,
          verifiedAt: new Date(),
        },
      });

      await tx.booking.update({
        where: { id: payment.booking.id },
        data: { status: 'PROVIDER_PENDING' },
      });

      await tx.bookingEvent.create({
        data: {
          bookingId: payment.booking.id,
          eventType: 'PAYMENT_VERIFIED_AWAITING_PROVIDER',
          fromStatus: currentStatus,
          toStatus: 'PROVIDER_PENDING',
          actorType: 'PAYMENT_GATEWAY',
          source: payment.gateway,
          correlationId,
          metadataRedactedJson: {
            paymentId: payment.id,
            amountMinor: payment.amountMinor,
          },
        },
      });
    });

    // 3. Call provider adapter to confirm inventory/booking
    const adapter = this.registry.getAdapter(payment.booking.provider.code);
    if (!adapter) {
      throw new BadRequestException({ code: 'PROVIDER_UNAVAILABLE', message: 'Provider adapter missing.' });
    }

    const decrypted = decryptSensitivePayload<Record<string, unknown>>(
      payment.booking.bookingPayloadEncrypted,
    );

    const providerResult = await adapter.createBooking({
      bookingId: payment.booking.id,
      idempotencyKey: payment.booking.idempotencyKey,
      providerQuoteRef: payment.booking.quote.providerQuoteRef,
      amountMinor: payment.booking.amountMinor,
      currency: 'INR',
      contactName: String(decrypted['contactName'] ?? 'Customer'),
      contactPhone: String(decrypted['contactPhone'] ?? ''),
      contactEmail: decrypted['contactEmail'] ? String(decrypted['contactEmail']) : undefined,
      payload: decrypted,
      simulateOutcome: (decrypted['simulateProviderOutcome'] as 'SUCCESS' | 'TIMEOUT' | 'FAILURE_AFTER_PAYMENT') || 'SUCCESS',
    });

    if (!providerResult.supported) {
      throw new BadRequestException({ code: 'PROVIDER_NOT_SUPPORTED', message: providerResult.reason });
    }

    // 4a. Provider confirmed -> PROVIDER_PENDING -> CONFIRMED
    if (providerResult.outcome === 'CONFIRMED') {
      const confirmed = await this.prisma.$transaction(async (tx) => {
        assertValidBookingTransition('PROVIDER_PENDING', 'CONFIRMED');
        const b = await tx.booking.update({
          where: { id: payment.booking.id },
          data: {
            status: 'CONFIRMED',
            providerBookingRef: providerResult.providerBookingRef,
            pnrOrVoucherCode: providerResult.pnrOrVoucherCode,
            ticketDetailsJson: providerResult.ticketDetails as object,
            confirmedAt: new Date(),
          },
        });
        await tx.bookingEvent.create({
          data: {
            bookingId: b.id,
            eventType: 'PROVIDER_BOOKING_CONFIRMED',
            fromStatus: 'PROVIDER_PENDING',
            toStatus: 'CONFIRMED',
            actorType: 'PROVIDER',
            source: payment.booking.provider.code,
            correlationId,
            metadataRedactedJson: {
              providerBookingRef: providerResult.providerBookingRef,
              pnrOrVoucherCode: providerResult.pnrOrVoucherCode,
            },
          },
        });
        await tx.notification.create({
          data: {
            userId: b.userId,
            channel: 'IN_APP',
            templateCode: 'BOOKING_CONFIRMED',
            title: `Confirmed: ${payment.booking.quote.title}`,
            body: `Ref ${b.clientReference} • PNR/Voucher: ${providerResult.pnrOrVoucherCode || 'Issued'} (${payment.booking.quote.sourceMode})`,
            status: 'SENT',
            sentAt: new Date(),
          },
        });
        await tx.outboxEvent.create({
          data: {
            aggregateType: 'BOOKING',
            aggregateId: b.id,
            eventType: 'SEND_BOOKING_CONFIRMATION',
            payloadJson: { bookingId: b.id, userId: b.userId },
          },
        });
        return b;
      });

      return {
        verified: true,
        paymentStatus: 'CAPTURED',
        bookingStatus: confirmed.status,
        bookingId: confirmed.id,
        clientReference: confirmed.clientReference,
        providerBookingRef: confirmed.providerBookingRef,
        pnrOrVoucherCode: confirmed.pnrOrVoucherCode,
        ticketDetails: confirmed.ticketDetailsJson,
      };
    }

    // 4b. Provider timed out -> PROVIDER_PENDING -> PENDING_RECONCILIATION
    if (providerResult.outcome === 'TIMEOUT' || providerResult.outcome === 'PENDING') {
      await this.prisma.$transaction(async (tx) => {
        assertValidBookingTransition('PROVIDER_PENDING', 'PENDING_RECONCILIATION');
        await tx.booking.update({
          where: { id: payment.booking.id },
          data: { status: 'PENDING_RECONCILIATION' },
        });
        await tx.bookingEvent.create({
          data: {
            bookingId: payment.booking.id,
            eventType: 'PROVIDER_TIMEOUT_RECONCILIATION_QUEUED',
            fromStatus: 'PROVIDER_PENDING',
            toStatus: 'PENDING_RECONCILIATION',
            actorType: 'SYSTEM',
            source: payment.booking.provider.code,
            correlationId,
            metadataRedactedJson: { errorCode: providerResult.errorCode, message: providerResult.errorMessage },
          },
        });
        await tx.outboxEvent.create({
          data: {
            aggregateType: 'BOOKING',
            aggregateId: payment.booking.id,
            eventType: 'RECONCILE_PROVIDER_BOOKING',
            payloadJson: { bookingId: payment.booking.id, paymentId: payment.id },
          },
        });
        await tx.notification.create({
          data: {
            userId: payment.booking.userId,
            channel: 'IN_APP',
            templateCode: 'BOOKING_RECONCILIATION',
            title: `Checking confirmation for ${payment.booking.clientReference}`,
            body: 'Payment was verified, and we are confirming your seat with the provider. If unconfirmed, an automatic full refund will be triggered.',
            status: 'SENT',
            sentAt: new Date(),
          },
        });
      });

      return {
        verified: true,
        paymentStatus: 'CAPTURED',
        bookingStatus: 'PENDING_RECONCILIATION',
        bookingId: payment.booking.id,
        clientReference: payment.booking.clientReference,
        message: providerResult.errorMessage,
      };
    }

    // 4c. Payment succeeded but provider failed -> PROVIDER_FAILED -> REFUND_PENDING + auto Refund
    const autoRefund = await this.prisma.$transaction(async (tx) => {
      assertValidBookingTransition('PROVIDER_PENDING', 'PROVIDER_FAILED');
      assertValidBookingTransition('PROVIDER_FAILED', 'REFUND_PENDING');

      await tx.bookingEvent.create({
        data: {
          bookingId: payment.booking.id,
          eventType: 'PROVIDER_CONFIRMATION_FAILED',
          fromStatus: 'PROVIDER_PENDING',
          toStatus: 'PROVIDER_FAILED',
          actorType: 'PROVIDER',
          source: payment.booking.provider.code,
          correlationId,
          metadataRedactedJson: {
            errorCode: providerResult.errorCode,
            errorMessage: providerResult.errorMessage,
          },
        },
      });

      const refund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          bookingId: payment.booking.id,
          amountMinor: payment.amountMinor,
          currency: payment.currency.trim(),
          status: 'PROCESSING',
          reasonCode: 'PROVIDER_CONFIRMATION_FAILED',
        },
      });

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'REFUND_INITIATED' },
      });

      await tx.booking.update({
        where: { id: payment.booking.id },
        data: { status: 'REFUND_PENDING' },
      });

      await tx.bookingEvent.create({
        data: {
          bookingId: payment.booking.id,
          eventType: 'AUTO_REFUND_INITIATED_ON_PROVIDER_FAILURE',
          fromStatus: 'PROVIDER_FAILED',
          toStatus: 'REFUND_PENDING',
          actorType: 'SYSTEM',
          source: 'PAYMENT_ENGINE',
          correlationId,
          metadataRedactedJson: { refundId: refund.id, amountMinor: refund.amountMinor },
        },
      });

      await tx.outboxEvent.create({
        data: {
          aggregateType: 'REFUND',
          aggregateId: refund.id,
          eventType: 'PROCESS_SANDBOX_REFUND',
          payloadJson: { refundId: refund.id, bookingId: payment.booking.id, paymentId: payment.id },
        },
      });

      await tx.notification.create({
        data: {
          userId: payment.booking.userId,
          channel: 'IN_APP',
          templateCode: 'AUTO_REFUND_INITIATED',
          title: `Automatic full refund initiated (${payment.booking.clientReference})`,
          body: `${providerResult.errorMessage || 'Provider could not confirm booking.'} Full refund initiated automatically.`,
          status: 'SENT',
          sentAt: new Date(),
        },
      });

      return refund;
    });

    return {
      verified: true,
      paymentStatus: 'REFUND_INITIATED',
      bookingStatus: 'REFUND_PENDING',
      bookingId: payment.booking.id,
      clientReference: payment.booking.clientReference,
      refundId: autoRefund.id,
      message: providerResult.errorMessage || 'Provider failed after payment; full automatic refund initiated.',
    };
  }

  async getPayment(paymentId: string, user: AuthenticatedUser) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true, refunds: true },
    });
    if (!payment) throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: 'Payment not found' });
    if (payment.booking.userId !== user.sub && user.role === 'CUSTOMER') {
      throw new ForbiddenException({ code: 'PAYMENT_FORBIDDEN', message: 'Access denied' });
    }
    return {
      id: payment.id,
      bookingId: payment.bookingId,
      gateway: payment.gateway,
      gatewayOrderRef: payment.gatewayOrderRef,
      gatewayPaymentRef: payment.gatewayPaymentRef,
      amountMinor: payment.amountMinor,
      currency: payment.currency.trim(),
      status: payment.status,
      verifiedAt: payment.verifiedAt,
      refunds: payment.refunds,
      createdAt: payment.createdAt,
    };
  }
}

@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class PaymentsController {
  constructor(@Inject(PaymentsService) private readonly paymentsService: PaymentsService) {}

  @Post('bookings/:bookingId/payment-intent')
  createIntent(
    @Req() req: RequestWithContext,
    @Param('bookingId') bookingId: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.paymentsService.createPaymentIntent(bookingId, req.user!, idempotencyKey);
  }

  @Post('payments/:paymentId/sandbox-authorize')
  sandboxAuthorize(
    @Req() req: RequestWithContext,
    @Param('paymentId') paymentId: string,
    @Body() body?: { outcome?: 'CAPTURED' | 'FAILED' },
  ) {
    return this.paymentsService.simulateSandboxGatewayCallback(
      paymentId,
      req.user!,
      body?.outcome === 'FAILED' ? 'FAILED' : 'CAPTURED',
    );
  }

  @Post('payments/verify')
  verify(
    @Req() req: RequestWithContext,
    @Body(new ZodValidationPipe(VerifyPaymentSchema)) body: VerifyPaymentDto,
  ) {
    return this.paymentsService.verifyPaymentAndConfirmBooking(
      body,
      req.user!,
      req.requestId || crypto.randomUUID(),
    );
  }

  @Get('payments/:paymentId')
  getOne(@Req() req: RequestWithContext, @Param('paymentId') paymentId: string) {
    return this.paymentsService.getPayment(paymentId, req.user!);
  }
}

@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
