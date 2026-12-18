import { loadMonorepoEnv } from './common/env.util';
loadMonorepoEnv();
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { StandardExceptionFilter } from './common/http.util';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: false, rawBody: true });

  app.use(helmet());
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin) return callback(null, true);
      const allowed = [
        process.env['WEB_URL'] || 'http://localhost:3100',
        process.env['ADMIN_URL'] || 'http://localhost:3101',
        'http://localhost:8081',
        'http://127.0.0.1:3100',
        'http://127.0.0.1:3101',
      ];
      if (
        allowed.includes(origin) ||
        /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
  });

  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new StandardExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Sutra Super App API')
    .setDescription(
      'Production-architecture modular monolith API for multi-provider discovery, compliant comparison, booking orchestration, verified payments, and admin operations.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('v1/docs', app, document);

  const port = Number(process.env['API_PORT'] || 4100);
  await app.listen(port, '0.0.0.0');
  console.log(`Sutra API listening on http://0.0.0.0:${port}/v1 (OpenAPI: http://localhost:${port}/v1/docs)`);
}

bootstrap();
