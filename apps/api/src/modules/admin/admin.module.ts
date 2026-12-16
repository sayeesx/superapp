import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AdminToggleFeatureFlagSchema,
  AdminUpdateSupportCaseSchema,
  assertValidBookingTransition,
} from '@sutra/contracts';
import crypto from 'crypto';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
  type AuthenticatedUser,
  type RequestWithContext,
} from '../../common/auth.guard';
import { redactSensitiveData, sha256Hex } from '../../common/crypto.util';
import { ZodValidationPipe } from '../../common/http.util';
import { PrismaService } from '../../prisma/prisma.module';
import { ProviderRegistryService } from '../providers/provider-registry.module';

@Injectable()
export class AdminService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ProviderRegistryService) private readonly registry: ProviderRegistryService,
  ) {}

  private async writeAudit(
    actor: AuthenticatedUser,
    action: string,
    resourceType: string,
    resourceId: string,
    ip: string | undefined,
    metadata: Record<string, unknown>,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actorId: actor.sub,
        actorRole: actor.role,
        action,
        resourceType,
        resourceId,
        ipHash: ip ? sha256Hex(ip) : null,
        metadataRedactedJson: redactSensitiveData(metadata) as object,
      },
    });
  }

  async getOverview() {
    const [
      userCount,
      bookingCount,
      confirmedBookings,
      reconciliationBookings,
      openSupportCases,
      paymentsAgg,
      refundsCount,
      integrations,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.booking.count(),
      this.prisma.booking.count({ where: { status: 'CONFIRMED' } }),
      this.prisma.booking.count({ where: { status: 'PENDING_RECONCILIATION' } }),
      this.prisma.supportCase.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      this.prisma.payment.aggregate({
        where: { status: 'CAPTURED' },
        _sum: { amountMinor: true },
        _count: true,
      }),
      this.prisma.refund.count(),
      this.prisma.providerIntegration.findMany(),
    ]);

    const modeCounts = integrations.reduce<Record<string, number>>((acc, item) => {
      acc[item.mode] = (acc[item.mode] || 0) + 1;
      return acc;
    }, {});

    return {
      environmentMode: process.env['APP_ENV'] || 'SANDBOX',
      metrics: {
        totalUsers: userCount,
        totalBookings: bookingCount,
        confirmedBookings,
        pendingReconciliation: reconciliationBookings,
        openSupportCases,
        capturedPaymentsCount: paymentsAgg._count,
        capturedVolumeMinor: paymentsAgg._sum.amountMinor ?? 0,
        totalRefunds: refundsCount,
      },
      integrationModes: modeCounts,
      generatedAt: new Date().toISOString(),
    };
  }

  async listUsers(q?: string) {
    const users = await this.prisma.user.findMany({
      where: q
        ? {
            OR: [
              { displayName: { contains: q, mode: 'insensitive' } },
              { phoneE164: { contains: q } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: { _count: { select: { bookings: true, supportCases: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return users.map((u) => ({
      id: u.id,
      displayName: u.displayName,
      phoneMasked: `${u.phoneE164.slice(0, 5)}*****${u.phoneE164.slice(-2)}`,
      role: u.role,
      status: u.status,
      preferredLocale: u.preferredLocale,
      bookingsCount: u._count.bookings,
      supportCasesCount: u._count.supportCases,
      createdAt: u.createdAt,
    }));
  }

  async listIntegrations() {
    const rows = await this.prisma.provider.findMany({
      include: { integrations: true, _count: { select: { bookings: true, quotes: true } } },
      orderBy: { displayName: 'asc' },
    });
    return rows.map((p) => {
      const i = p.integrations[0];
      const adapter = this.registry.getAdapter(p.code);
      return {
        providerId: p.id,
        code: p.code,
        displayName: p.displayName,
        legalEntity: p.legalEntity,
        status: p.status,
        mode: i?.mode ?? 'UNAVAILABLE',
        healthStatus: i?.healthStatus ?? 'UNKNOWN',
        lastHealthCheckAt: i?.lastHealthCheckAt ?? null,
        capabilities: i?.capabilitiesJson ?? {},
        regionCodes: i?.regionCodes ?? [],
        categories: adapter?.descriptor.categories ?? [],
        totalQuotes: p._count.quotes,
        totalBookings: p._count.bookings,
      };
    });
  }

  async runProviderHealthCheck(providerCode: string, actor: AuthenticatedUser, ip?: string) {
    const provider = await this.prisma.provider.findUnique({
      where: { code: providerCode },
      include: { integrations: true },
    });
    if (!provider || !provider.integrations[0]) {
      throw new NotFoundException({ code: 'PROVIDER_NOT_FOUND', message: 'Provider integration not found.' });
    }
    const integration = provider.integrations[0];
    const healthStatus = integration.mode === 'UNAVAILABLE' ? 'DOWN' : 'HEALTHY';
    const updated = await this.prisma.providerIntegration.update({
      where: { id: integration.id },
      data: { healthStatus, lastHealthCheckAt: new Date() },
    });
    await this.writeAudit(actor, 'PROVIDER_HEALTH_CHECK', 'provider_integration', integration.id, ip, {
      providerCode,
      healthStatus,
    });
    return updated;
  }

  async listBookings(status?: string) {
    return this.prisma.booking.findMany({
      where: status ? { status: status as never } : undefined,
      include: {
        user: { select: { id: true, displayName: true } },
        provider: { select: { code: true, displayName: true } },
        category: { select: { code: true, name: true } },
        quote: { select: { title: true, sourceMode: true } },
        payments: true,
        refunds: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async getBookingTimeline(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        provider: true,
        category: true,
        quote: true,
        payments: true,
        refunds: true,
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found.' });
    return {
      id: booking.id,
      clientReference: booking.clientReference,
      providerBookingRef: booking.providerBookingRef,
      pnrOrVoucherCode: booking.pnrOrVoucherCode,
      status: booking.status,
      amountMinor: booking.amountMinor,
      currency: booking.currency.trim(),
      providerName: booking.provider.displayName,
      categoryName: booking.category.name,
      sourceMode: booking.quote.sourceMode,
      payments: booking.payments,
      refunds: booking.refunds,
      events: booking.events,
    };
  }

  /**
   * Privileged reconciliation action ONLY for PENDING_RECONCILIATION bookings.
   * Confirmed bookings cannot be silently altered.
   */
  async reconcileBooking(
    bookingId: string,
    resolution: 'CONFIRM' | 'TRIGGER_REFUND',
    actor: AuthenticatedUser,
    correlationId: string,
    ip?: string,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payments: { where: { status: 'CAPTURED' } }, provider: true },
    });
    if (!booking) throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
    if (booking.status !== 'PENDING_RECONCILIATION') {
      throw new BadRequestException({
        code: 'IMMUTABLE_BOOKING_RECORD',
        message: `Admin cannot mutate booking in status ${booking.status}. Only PENDING_RECONCILIATION records may be reconciled.`,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      if (resolution === 'CONFIRM') {
        assertValidBookingTransition('PENDING_RECONCILIATION', 'CONFIRMED');
        await tx.booking.update({
          where: { id: booking.id },
          data: {
            status: 'CONFIRMED',
            providerBookingRef: `RECON-${booking.clientReference}`,
            pnrOrVoucherCode: `REC${booking.id.slice(0, 6).toUpperCase()}`,
            confirmedAt: new Date(),
          },
        });
        await tx.bookingEvent.create({
          data: {
            bookingId: booking.id,
            eventType: 'ADMIN_RECONCILED_CONFIRMED',
            fromStatus: 'PENDING_RECONCILIATION',
            toStatus: 'CONFIRMED',
            actorType: actor.role,
            actorId: actor.sub,
            source: 'ADMIN_CONSOLE',
            correlationId,
          },
        });
      } else {
        assertValidBookingTransition('PENDING_RECONCILIATION', 'REFUND_PENDING');
        const pay = booking.payments[0];
        if (pay) {
          await tx.refund.create({
            data: {
              paymentId: pay.id,
              bookingId: booking.id,
              amountMinor: pay.amountMinor,
              currency: pay.currency.trim(),
              status: 'PROCESSING',
              reasonCode: 'RECONCILIATION_REFUND',
            },
          });
          await tx.payment.update({ where: { id: pay.id }, data: { status: 'REFUND_INITIATED' } });
        }
        await tx.booking.update({
          where: { id: booking.id },
          data: { status: 'REFUND_PENDING' },
        });
        await tx.bookingEvent.create({
          data: {
            bookingId: booking.id,
            eventType: 'ADMIN_RECONCILED_REFUND_TRIGGERED',
            fromStatus: 'PENDING_RECONCILIATION',
            toStatus: 'REFUND_PENDING',
            actorType: actor.role,
            actorId: actor.sub,
            source: 'ADMIN_CONSOLE',
            correlationId,
          },
        });
      }
    });

    await this.writeAudit(actor, 'BOOKING_RECONCILED', 'booking', booking.id, ip, { resolution });
    return this.getBookingTimeline(booking.id);
  }

  async listPayments() {
    return this.prisma.payment.findMany({
      include: { booking: { select: { clientReference: true, status: true } }, refunds: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async listRefunds() {
    return this.prisma.refund.findMany({
      include: {
        booking: { select: { clientReference: true, status: true } },
        payment: { select: { gateway: true, gatewayPaymentRef: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async listSupportCases() {
    return this.prisma.supportCase.findMany({
      include: {
        user: { select: { id: true, displayName: true } },
        booking: { select: { id: true, clientReference: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async updateSupportCase(
    caseId: string,
    dto: { status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_PROVIDER' | 'RESOLVED' | 'CLOSED'; resolutionNote?: string },
    actor: AuthenticatedUser,
    ip?: string,
  ) {
    const updated = await this.prisma.supportCase.update({
      where: { id: caseId },
      data: {
        status: dto.status,
        resolutionNote: dto.resolutionNote,
        assignedTo: actor.displayName,
      },
    });
    await this.writeAudit(actor, 'SUPPORT_CASE_UPDATED', 'support_case', caseId, ip, {
      status: dto.status,
    });
    return updated;
  }

  async listFeatureFlags() {
    return this.prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
  }

  async toggleFeatureFlag(
    dto: { key: string; enabled: boolean; description?: string },
    actor: AuthenticatedUser,
    ip?: string,
  ) {
    const updated = await this.prisma.featureFlag.upsert({
      where: { key: dto.key },
      update: { enabled: dto.enabled, updatedBy: actor.displayName },
      create: {
        key: dto.key,
        enabled: dto.enabled,
        description: dto.description || 'Admin-managed feature flag',
        updatedBy: actor.displayName,
      },
    });
    await this.writeAudit(actor, 'FEATURE_FLAG_UPDATED', 'feature_flag', dto.key, ip, {
      enabled: dto.enabled,
    });
    return updated;
  }

  async listAuditLogs() {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async getSystemHealth() {
    const dbStart = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - dbStart;
    const pendingOutbox = await this.prisma.outboxEvent.count({ where: { status: 'PENDING' } });
    const failedOutbox = await this.prisma.outboxEvent.count({ where: { status: 'FAILED' } });
    const webhookCount = await this.prisma.webhookEvent.count();

    return {
      status: 'HEALTHY',
      environmentMode: process.env['APP_ENV'] || 'SANDBOX',
      database: { status: 'UP', latencyMs: dbLatencyMs },
      outbox: { pending: pendingOutbox, failed: failedOutbox },
      webhooksProcessed: webhookCount,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}

@ApiTags('Admin Operations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPPORT')
@Controller('admin')
export class AdminController {
  constructor(@Inject(AdminService) private readonly adminService: AdminService) {}

  @Get('overview')
  overview() {
    return this.adminService.getOverview();
  }

  @Get('users')
  users(@Query('q') q?: string) {
    return this.adminService.listUsers(q);
  }

  @Get('integrations')
  integrations() {
    return this.adminService.listIntegrations();
  }

  @Post('integrations/:providerCode/health-check')
  healthCheck(@Req() req: RequestWithContext, @Param('providerCode') providerCode: string) {
    return this.adminService.runProviderHealthCheck(providerCode, req.user!, req.ip);
  }

  @Get('bookings')
  bookings(@Query('status') status?: string) {
    return this.adminService.listBookings(status);
  }

  @Get('bookings/:bookingId/timeline')
  timeline(@Param('bookingId') bookingId: string) {
    return this.adminService.getBookingTimeline(bookingId);
  }

  @Post('bookings/:bookingId/reconcile')
  @Roles('ADMIN')
  reconcile(
    @Req() req: RequestWithContext,
    @Param('bookingId') bookingId: string,
    @Body() body: { resolution: 'CONFIRM' | 'TRIGGER_REFUND' },
  ) {
    return this.adminService.reconcileBooking(
      bookingId,
      body.resolution,
      req.user!,
      req.requestId || crypto.randomUUID(),
      req.ip,
    );
  }

  @Get('payments')
  payments() {
    return this.adminService.listPayments();
  }

  @Get('refunds')
  refunds() {
    return this.adminService.listRefunds();
  }

  @Get('support-cases')
  supportCases() {
    return this.adminService.listSupportCases();
  }

  @Patch('support-cases/:caseId')
  updateSupportCase(
    @Req() req: RequestWithContext,
    @Param('caseId') caseId: string,
    @Body(new ZodValidationPipe(AdminUpdateSupportCaseSchema))
    body: { status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_PROVIDER' | 'RESOLVED' | 'CLOSED'; resolutionNote?: string },
  ) {
    return this.adminService.updateSupportCase(caseId, body, req.user!, req.ip);
  }

  @Get('feature-flags')
  flags() {
    return this.adminService.listFeatureFlags();
  }

  @Post('feature-flags')
  @Roles('ADMIN')
  toggleFlag(
    @Req() req: RequestWithContext,
    @Body(new ZodValidationPipe(AdminToggleFeatureFlagSchema))
    body: { key: string; enabled: boolean; description?: string },
  ) {
    return this.adminService.toggleFeatureFlag(body, req.user!, req.ip);
  }

  @Get('audit-logs')
  auditLogs() {
    return this.adminService.listAuditLogs();
  }

  @Get('system-health')
  systemHealth() {
    return this.adminService.getSystemHealth();
  }
}

@Module({
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
