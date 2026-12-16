import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { StandardExceptionFilter } from './common/http.util';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });

  app.use(helmet());
  app.enableCors({
    origin: [
      process.env['WEB_URL'] || 'http://localhost:3100',
      process.env['ADMIN_URL'] || 'http://localhost:3101',
      'http://localhost:8081',
      'http://127.0.0.1:3100',
      'http://127.0.0.1:3101',
    ],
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
  await app.listen(port);
  console.log(`Sutra API listening on http://localhost:${port}/v1 (OpenAPI: http://localhost:${port}/v1/docs)`);
}

bootstrap();
