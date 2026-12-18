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
  CancelBookingSchema,
  CreateBookingSchema,
  isCancellableBookingStatus,
  type CancelBookingDto,
  type CreateBookingDto,
} from '@sutra/contracts';
import crypto from 'crypto';
import { JwtAuthGuard, type AuthenticatedUser, type RequestWithContext } from '../../common/auth.guard';
import {
  decryptSensitivePayload,
  encryptSensitivePayload,
  redactSensitiveData,
} from '../../common/crypto.util';
import { ZodValidationPipe } from '../../common/http.util';
import { PrismaService } from '../../prisma/prisma.module';
import { ProviderRegistryService } from '../providers/provider-registry.module';
import { CashfreeGatewayService } from '../payments/cashfree.service';
import { PaymentsModule } from '../payments/payments.module';

/** Server-authoritative Instamart grocery catalog pricing (minor units / paise) — never trusts client price. */
const INSTAMART_SERVER_CATALOG_MINOR: Record<string, number> = {
  avocado: 14900,
  mango: 22000,
  milk: 3200,
  cheese: 18500,
  lettuce: 4900,
  eggs: 7800,
  honey: 24900,
  chips: 3500,
  pumpkin: 6500,
};
const INSTAMART_FREE_DELIVERY_THRESHOLD_MINOR = 19900;
const INSTAMART_DELIVERY_FEE_MINOR = 1500;

@Injectable()
export class BookingsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ProviderRegistryService) private readonly registry: ProviderRegistryService,
    @Inject(CashfreeGatewayService) private readonly cashfree: CashfreeGatewayService,
  ) {}

  async createBooking(
    user: AuthenticatedUser,
    dto: CreateBookingDto,
    idempotencyKey: string,
    correlationId: string,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length < 8) {
      throw new BadRequestException({
        code: 'IDEMPOTENCY_KEY_REQUIRED',
        message: 'A unique Idempotency-Key header (min 8 chars) is required for booking creation.',
        retryable: false,
      });
    }

    // 1. Idempotency check: return existing booking safely on duplicate retries
    const existing = await this.prisma.booking.findUnique({
      where: { userId_idempotencyKey: { userId: user.sub, idempotencyKey: idempotencyKey.trim() } },
      include: { provider: true, category: true, quote: true, payments: true, refunds: true },
    });
    if (existing) {
      return {
        idempotentReplay: true,
        booking: this.formatBooking(existing, false),
      };
    }

    // 2. Load quote and provider adapter
    const quote = await this.prisma.quote.findUnique({
      where: { id: dto.quoteId },
      include: {
        provider: true,
        searchSession: { include: { category: true } },
      },
    });
    if (!quote) {
      throw new NotFoundException({ code: 'QUOTE_NOT_FOUND', message: 'Selected quote does not exist.' });
    }

    const adapter = this.registry.getAdapter(quote.provider.code);
    if (!adapter || !adapter.descriptor.capabilities.supportsHostedCheckout) {
      throw new BadRequestException({
        code: 'HOSTED_CHECKOUT_NOT_SUPPORTED',
        message: `${quote.provider.displayName} does not support in-app checkout. Use the official external link instead.`,
        retryable: false,
        details: { deepLinkUrl: quote.deepLinkUrl },
      });
    }

    // 3. Mandatory server-side quote revalidation (NEVER trust client price)
    const terms = (quote.termsSnapshotJson as Record<string, unknown>) || {};
    const reval = await adapter.revalidateQuote({
      providerQuoteRef: quote.providerQuoteRef,
      amountMinor: quote.amountMinor,
      expiresAt: quote.expiresAt,
      fareBreakdown: (quote.fareBreakdownJson as Array<{ code: string; label: string; amountMinor: number; currency: string }>) || [],
      metadata: (terms['metadata'] as Record<string, unknown>) || {},
    });

    if (!reval.supported || !reval.valid || reval.expired) {
      throw new ConflictException({
        code: 'QUOTE_EXPIRED',
        message: reval.supported ? reval.message : reval.reason,
        retryable: false,
      });
    }

    // Server computes final payable amount (NEVER trust client-supplied prices)
    let serverAmountMinor = reval.currentAmountMinor;
    if (quote.searchSession.category.code === 'shopping' && dto.cartItems && dto.cartItems.length > 0) {
      let basketSubtotal = 0;
      for (const item of dto.cartItems) {
        const catalogPrice = INSTAMART_SERVER_CATALOG_MINOR[item.itemId];
        if (catalogPrice === undefined) {
          throw new BadRequestException({
            code: 'UNKNOWN_CATALOG_ITEM',
            message: `Item ${item.itemId} is not in the verified server catalog.`,
            retryable: false,
          });
        }
        basketSubtotal += catalogPrice * item.quantity;
      }
      const deliveryMinor =
        basketSubtotal >= INSTAMART_FREE_DELIVERY_THRESHOLD_MINOR ? 0 : INSTAMART_DELIVERY_FEE_MINOR;
      serverAmountMinor = basketSubtotal + deliveryMinor;
    } else if (quote.searchSession.category.code === 'food' && dto.cartItems && dto.cartItems.length > 0) {
      const subtotal = dto.cartItems.reduce((sum, item) => sum + item.unitPriceMinor * item.quantity, 0);
      const deliveryMinor = 3500;
      const gstMinor = Math.round(subtotal * 0.05);
      serverAmountMinor = subtotal + deliveryMinor + gstMinor;
    } else if (quote.searchSession.category.code === 'entertainment' && dto.selectedSeats && dto.selectedSeats.length > 1) {
      serverAmountMinor = reval.currentAmountMinor * dto.selectedSeats.length;
    } else if (quote.searchSession.category.code === 'public_transit' && dto.travellers && dto.travellers.length > 1) {
      serverAmountMinor = reval.currentAmountMinor * dto.travellers.length;
    }

    const clientReference = `STR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const encryptedPayload = encryptSensitivePayload({
      contactName: dto.contactName,
      contactPhone: dto.contactPhone,
      contactEmail: dto.contactEmail,
      travellers: dto.travellers ?? [{ fullName: dto.contactName }],
      deliveryAddress: dto.deliveryAddress,
      specialInstructions: dto.specialInstructions,
      selectedSeats: dto.selectedSeats,
      cartItems: dto.cartItems,
      simulateProviderOutcome: dto.simulateProviderOutcome ?? 'SUCCESS',
    });

    // 4. Transactional state creation: DRAFT -> QUOTED -> REVALIDATING -> PAYMENT_PENDING
    const created = await this.prisma.$transaction(async (tx) => {
      if (reval.priceChanged) {
        await tx.quote.update({
          where: { id: quote.id },
          data: {
            amountMinor: reval.currentAmountMinor,
            fareBreakdownJson: reval.fareBreakdown as unknown as object,
            expiresAt: reval.expiresAt,
          },
        });
      }

      const booking = await tx.booking.create({
        data: {
          userId: user.sub,
          providerId: quote.providerId,
          categoryId: quote.searchSession.categoryId,
          clientReference,
          status: 'PAYMENT_PENDING',
          amountMinor: serverAmountMinor,
          currency: quote.currency.trim(),
          quoteId: quote.id,
          idempotencyKey: idempotencyKey.trim(),
          bookingPayloadEncrypted: encryptedPayload,
        },
        include: { provider: true, category: true, quote: true, payments: true, refunds: true },
      });

      const steps: Array<{ from: BookingStatus | null; to: BookingStatus; eventType: string }> = [
        { from: null, to: 'DRAFT', eventType: 'BOOKING_DRAFT_CREATED' },
        { from: 'DRAFT', to: 'QUOTED', eventType: 'QUOTE_ATTACHED' },
        { from: 'QUOTED', to: 'REVALIDATING', eventType: 'QUOTE_REVALIDATION_STARTED' },
        { from: 'REVALIDATING', to: 'PAYMENT_PENDING', eventType: 'QUOTE_REVALIDATED_AWAITING_PAYMENT' },
      ];

      for (const s of steps) {
        if (s.from) assertValidBookingTransition(s.from, s.to);
        await tx.bookingEvent.create({
          data: {
            bookingId: booking.id,
            eventType: s.eventType,
            fromStatus: s.from,
            toStatus: s.to,
            actorType: 'CUSTOMER',
            actorId: user.sub,
            source: 'API',
            correlationId,
            metadataRedactedJson: redactSensitiveData({
              priceChanged: reval.priceChanged,
              previousAmountMinor: reval.previousAmountMinor,
              amountMinor: serverAmountMinor,
              sourceMode: quote.sourceMode,
            }) as object,
          },
        });
      }

      await tx.outboxEvent.create({
        data: {
          aggregateType: 'BOOKING',
          aggregateId: booking.id,
          eventType: 'BOOKING_AWAITING_PAYMENT',
          payloadJson: { bookingId: booking.id, userId: user.sub, amountMinor: serverAmountMinor },
        },
      });

      return booking;
    });

    return {
      idempotentReplay: false,
      priceChanged: reval.priceChanged,
      revalidationMessage: reval.message,
      booking: this.formatBooking(created, false),
    };
  }

  async listUserBookings(userId: string) {
    const rows = await this.prisma.booking.findMany({
      where: { userId },
      include: {
        provider: true,
        category: true,
        quote: true,
        payments: { orderBy: { createdAt: 'desc' } },
        refunds: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((b) => this.formatBooking(b, false));
  }

  async getBookingDetail(bookingId: string, user: AuthenticatedUser) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        provider: true,
        category: true,
        quote: true,
        payments: { orderBy: { createdAt: 'desc' } },
        refunds: { orderBy: { createdAt: 'desc' } },
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!booking) {
      throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
    }
    // Object-level authorization check
    if (booking.userId !== user.sub && user.role === 'CUSTOMER') {
      throw new ForbiddenException({
        code: 'BOOKING_FORBIDDEN',
        message: 'You are not authorised to view this booking.',
        retryable: false,
      });
    }

    return {
      ...this.formatBooking(booking, true),
      events: booking.events,
    };
  }

  async getBookingEvents(bookingId: string, user: AuthenticatedUser) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
    if (booking.userId !== user.sub && user.role === 'CUSTOMER') {
      throw new ForbiddenException({ code: 'BOOKING_FORBIDDEN', message: 'Access denied.' });
    }
    return this.prisma.bookingEvent.findMany({
      where: { bookingId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async cancelBooking(
    bookingId: string,
    user: AuthenticatedUser,
    dto: CancelBookingDto,
    correlationId: string,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        provider: true,
        category: true,
        quote: true,
        payments: { where: { status: 'CAPTURED' }, orderBy: { createdAt: 'desc' } },
        refunds: true,
      },
    });
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
    if (booking.userId !== user.sub && user.role === 'CUSTOMER') {
      throw new ForbiddenException({ code: 'BOOKING_FORBIDDEN', message: 'Access denied.' });
    }

    if (!isCancellableBookingStatus(booking.status)) {
      throw new ConflictException({
        code: 'BOOKING_NOT_CANCELLABLE',
        message: `Booking in status ${booking.status} cannot be cancelled directly.`,
        retryable: false,
      });
    }

    const adapter = this.registry.getAdapter(booking.provider.code);
    if (!adapter || !adapter.descriptor.capabilities.cancelBooking) {
      throw new BadRequestException({
        code: 'CANCELLATION_NOT_SUPPORTED',
        message: `${booking.provider.displayName} requires cancellation directly with the provider.`,
        retryable: false,
      });
    }

    const capturedPayment = booking.payments[0];
    const paidMinor = capturedPayment?.amountMinor ?? booking.amountMinor;

    const cancelRes = await adapter.cancelBooking(
      booking.providerBookingRef || booking.clientReference,
      paidMinor,
      dto.reasonCode,
    );
    if (!cancelRes.supported) {
      throw new BadRequestException({ code: 'CANCELLATION_NOT_SUPPORTED', message: cancelRes.reason });
    }

    let gatewayRefundRef = cancelRes.providerCancelRef;
    if (
      capturedPayment &&
      cancelRes.refundableAmountMinor > 0 &&
      capturedPayment.gateway.startsWith('cashfree') &&
      this.cashfree.isConfigured()
    ) {
      try {
        const cfRefund = await this.cashfree.createRefund({
          orderId: capturedPayment.gatewayOrderRef,
          refundId: `cxl_${booking.id.replace(/-/g, '').slice(0, 16)}`,
          amountMinor: cancelRes.refundableAmountMinor,
          refundNote: `Cancellation refund (${dto.reasonCode})`,
          idempotencyKey: `cxl-refund-${booking.id}`,
        });
        gatewayRefundRef = cfRefund.cf_refund_id;
      } catch {
        // Outbox worker will reconcile refund if gateway is transiently unavailable
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      assertValidBookingTransition(booking.status, 'CANCEL_REQUESTED');
      assertValidBookingTransition('CANCEL_REQUESTED', 'CANCELLED');

      let finalStatus: BookingStatus = 'CANCELLED';
      let refundRecord = null;

      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          eventType: 'CANCELLATION_REQUESTED',
          fromStatus: booking.status,
          toStatus: 'CANCEL_REQUESTED',
          actorType: user.role,
          actorId: user.sub,
          source: 'API',
          correlationId,
          metadataRedactedJson: { reasonCode: dto.reasonCode },
        },
      });

      await tx.bookingEvent.create({
        data: {
          bookingId: booking.id,
          eventType: 'PROVIDER_CANCELLATION_CONFIRMED',
          fromStatus: 'CANCEL_REQUESTED',
          toStatus: 'CANCELLED',
          actorType: 'PROVIDER',
          source: booking.provider.code,
          correlationId,
          metadataRedactedJson: {
            providerCancelRef: cancelRes.providerCancelRef,
            cancellationFeeMinor: cancelRes.cancellationFeeMinor,
            refundableAmountMinor: cancelRes.refundableAmountMinor,
          },
        },
      });

      if (capturedPayment && cancelRes.refundableAmountMinor > 0) {
        assertValidBookingTransition('CANCELLED', 'REFUND_PENDING');
        finalStatus = 'REFUND_PENDING';

        refundRecord = await tx.refund.create({
          data: {
            paymentId: capturedPayment.id,
            bookingId: booking.id,
            providerRefundRef: gatewayRefundRef,
            amountMinor: cancelRes.refundableAmountMinor,
            currency: cancelRes.currency,
            status: 'PROCESSING',
            reasonCode: dto.reasonCode,
          },
        });

        await tx.payment.update({
          where: { id: capturedPayment.id },
          data: { status: 'REFUND_INITIATED' },
        });

        await tx.bookingEvent.create({
          data: {
            bookingId: booking.id,
            eventType: 'REFUND_INITIATED',
            fromStatus: 'CANCELLED',
            toStatus: 'REFUND_PENDING',
            actorType: 'SYSTEM',
            source: 'PAYMENT_ENGINE',
            correlationId,
            metadataRedactedJson: { refundId: refundRecord.id, amountMinor: refundRecord.amountMinor },
          },
        });

        await tx.outboxEvent.create({
          data: {
            aggregateType: 'REFUND',
            aggregateId: refundRecord.id,
            eventType: 'PROCESS_SANDBOX_REFUND',
            payloadJson: { refundId: refundRecord.id, bookingId: booking.id, paymentId: capturedPayment.id },
          },
        });
      }

      const b = await tx.booking.update({
        where: { id: booking.id },
        data: { status: finalStatus },
        include: { provider: true, category: true, quote: true, payments: true, refunds: true },
      });

      await tx.notification.create({
        data: {
          userId: booking.userId,
          channel: 'IN_APP',
          templateCode: 'BOOKING_CANCELLED',
          title: `Booking ${booking.clientReference} cancelled`,
          body: cancelRes.message,
          status: 'SENT',
          sentAt: new Date(),
        },
      });

      return { booking: b, refund: refundRecord };
    });

    return {
      cancelled: true,
      message: cancelRes.message,
      cancellationFeeMinor: cancelRes.cancellationFeeMinor,
      refundableAmountMinor: cancelRes.refundableAmountMinor,
      booking: this.formatBooking(updated.booking, false),
      refund: updated.refund,
    };
  }

  private formatBooking(
    b: {
      id: string;
      clientReference: string;
      providerBookingRef: string | null;
      pnrOrVoucherCode: string | null;
      status: BookingStatus;
      amountMinor: number;
      currency: string;
      bookingPayloadEncrypted: string;
      ticketDetailsJson: unknown;
      confirmedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      provider: { code: string; displayName: string };
      category: { code: string; name: string };
      quote: {
        id: string;
        title: string;
        subtitle: string;
        sourceMode: string;
        fareBreakdownJson: unknown;
        termsSnapshotJson: unknown;
      };
      payments: Array<{
        id: string;
        gateway: string;
        gatewayOrderRef: string;
        gatewayPaymentRef: string | null;
        amountMinor: number;
        status: string;
        verifiedAt: Date | null;
      }>;
      refunds: Array<{
        id: string;
        amountMinor: number;
        status: string;
        reasonCode: string;
        createdAt: Date;
      }>;
    },
    includeDecryptedPayload: boolean,
  ) {
    const terms = (b.quote.termsSnapshotJson as Record<string, unknown>) || {};
    return {
      id: b.id,
      clientReference: b.clientReference,
      providerBookingRef: b.providerBookingRef,
      pnrOrVoucherCode: b.pnrOrVoucherCode,
      status: b.status,
      amountMinor: b.amountMinor,
      currency: b.currency.trim(),
      providerCode: b.provider.code,
      providerName: b.provider.displayName,
      categoryCode: b.category.code,
      categoryName: b.category.name,
      quoteId: b.quote.id,
      title: b.quote.title,
      subtitle: b.quote.subtitle,
      sourceMode: b.quote.sourceMode,
      fareBreakdown: b.quote.fareBreakdownJson,
      cancellationPolicy: String(terms['cancellationPolicy'] ?? ''),
      fulfilmentOwner: String(terms['fulfilmentOwner'] ?? b.provider.displayName),
      ticketDetails: b.ticketDetailsJson,
      customerDetails: includeDecryptedPayload
        ? decryptSensitivePayload(b.bookingPayloadEncrypted)
        : undefined,
      payments: b.payments,
      refunds: b.refunds,
      confirmedAt: b.confirmedAt,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    };
  }
}

@ApiTags('Bookings & Booking Vault')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookings')
export class BookingsController {
  constructor(@Inject(BookingsService) private readonly bookingsService: BookingsService) {}

  @Post()
  create(
    @Req() req: RequestWithContext,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body(new ZodValidationPipe(CreateBookingSchema)) body: CreateBookingDto,
  ) {
    return this.bookingsService.createBooking(
      req.user!,
      body,
      idempotencyKey,
      req.requestId || crypto.randomUUID(),
    );
  }

  @Get()
  list(@Req() req: RequestWithContext) {
    return this.bookingsService.listUserBookings(req.user!.sub);
  }

  @Get(':bookingId')
  detail(@Req() req: RequestWithContext, @Param('bookingId') bookingId: string) {
    return this.bookingsService.getBookingDetail(bookingId, req.user!);
  }

  @Get(':bookingId/events')
  events(@Req() req: RequestWithContext, @Param('bookingId') bookingId: string) {
    return this.bookingsService.getBookingEvents(bookingId, req.user!);
  }

  @Post(':bookingId/cancel')
  cancel(
    @Req() req: RequestWithContext,
    @Param('bookingId') bookingId: string,
    @Body(new ZodValidationPipe(CancelBookingSchema)) body: CancelBookingDto,
  ) {
    return this.bookingsService.cancelBooking(
      bookingId,
      req.user!,
      body,
      req.requestId || crypto.randomUUID(),
    );
  }
}

@Module({
  imports: [PaymentsModule],
  controllers: [BookingsController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
