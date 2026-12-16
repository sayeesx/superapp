import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ZodSchema } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodSchema) {}

  transform(value: unknown): unknown {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Input validation failed',
        retryable: false,
        details: {
          issues: result.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        },
      });
    }
    return result.data;
  }
}

@Catch()
export class StandardExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = req.requestId || 'req-unknown';

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null && 'code' in body) {
        const typed = body as Record<string, unknown>;
        res.status(status).json({
          code: String(typed['code']),
          message: String(typed['message'] ?? exception.message),
          requestId,
          retryable: Boolean(typed['retryable'] ?? status >= 500),
          details: typed['details'],
        });
        return;
      }

      res.status(status).json({
        code: HttpStatus[status] || 'HTTP_ERROR',
        message:
          typeof body === 'string'
            ? body
            : typeof body === 'object' && body !== null && 'message' in body
              ? Array.isArray((body as { message: unknown }).message)
                ? (body as { message: string[] }).message.join('; ')
                : String((body as { message: unknown }).message)
              : exception.message,
        requestId,
        retryable: status === 429 || status >= 500,
      });
      return;
    }

    // Never leak internal stack traces or secrets to clients
    console.error(`[${requestId}] Unhandled error:`, exception instanceof Error ? exception.message : 'Unknown');
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred. Please retry.',
      requestId,
      retryable: true,
    });
  }
}
