import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateSupportCaseSchema, type CreateSupportCaseDto } from '@sutra/contracts';
import { JwtAuthGuard, type AuthenticatedUser, type RequestWithContext } from '../../common/auth.guard';
import { ZodValidationPipe } from '../../common/http.util';
import { PrismaService } from '../../prisma/prisma.module';

@Injectable()
export class SupportService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async listCases(userId: string) {
    return this.prisma.supportCase.findMany({
      where: { userId },
      include: { booking: { include: { provider: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCase(user: AuthenticatedUser, dto: CreateSupportCaseDto) {
    let fulfilmentOwner = 'Sutra Customer Support';
    if (dto.bookingId) {
      const booking = await this.prisma.booking.findUnique({
        where: { id: dto.bookingId },
        include: { provider: true, quote: true },
      });
      if (!booking) {
        throw new NotFoundException({ code: 'BOOKING_NOT_FOUND', message: 'Referenced booking not found.' });
      }
      if (booking.userId !== user.sub && user.role === 'CUSTOMER') {
        throw new ForbiddenException({ code: 'BOOKING_FORBIDDEN', message: 'Access denied.' });
      }
      const terms = (booking.quote.termsSnapshotJson as Record<string, unknown>) || {};
      fulfilmentOwner = String(terms['fulfilmentOwner'] || booking.provider.displayName);
    }

    const created = await this.prisma.supportCase.create({
      data: {
        userId: user.sub,
        bookingId: dto.bookingId ?? null,
        category: dto.category,
        subject: dto.subject,
        description: dto.description,
        fulfilmentOwner,
        status: 'OPEN',
      },
    });

    await this.prisma.notification.create({
      data: {
        userId: user.sub,
        channel: 'IN_APP',
        templateCode: 'SUPPORT_CASE_CREATED',
        title: `Support ticket opened: ${dto.subject}`,
        body: `Case ID ${created.id.slice(0, 8).toUpperCase()} assigned for review. Fulfilment owner: ${fulfilmentOwner}.`,
        status: 'SENT',
        sentAt: new Date(),
      },
    });

    return created;
  }

  async listNotifications(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }
}

@ApiTags('Support & Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class SupportController {
  constructor(@Inject(SupportService) private readonly supportService: SupportService) {}

  @Get('support-cases')
  listCases(@Req() req: RequestWithContext) {
    return this.supportService.listCases(req.user!.sub);
  }

  @Post('support-cases')
  createCase(
    @Req() req: RequestWithContext,
    @Body(new ZodValidationPipe(CreateSupportCaseSchema)) body: CreateSupportCaseDto,
  ) {
    return this.supportService.createCase(req.user!, body);
  }

  @Get('notifications')
  listNotifications(@Req() req: RequestWithContext) {
    return this.supportService.listNotifications(req.user!.sub);
  }
}

@Module({
  controllers: [SupportController],
  providers: [SupportService],
})
export class SupportModule {}
