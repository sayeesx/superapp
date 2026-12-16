import { Controller, Get, Inject, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CorrelationMiddleware } from './common/auth.guard';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { DiscoveryModule } from './modules/discovery/discovery.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ProviderRegistryModule } from './modules/providers/provider-registry.module';
import { SupportModule } from './modules/support/support.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { PrismaModule, PrismaService } from './prisma/prisma.module';

@ApiTags('Health')
@Controller('health')
class HealthController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      service: 'sutra-api',
      environmentMode: process.env['APP_ENV'] || 'SANDBOX',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    PrismaModule,
    ProviderRegistryModule,
    AuthModule,
    DiscoveryModule,
    BookingsModule,
    PaymentsModule,
    WebhooksModule,
    SupportModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationMiddleware).forRoutes('*');
  }
}
