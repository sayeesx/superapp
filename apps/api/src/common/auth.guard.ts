import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  NestMiddleware,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@sutra/contracts';

export interface AuthenticatedUser {
  sub: string;
  phoneE164: string;
  role: UserRole;
  displayName: string;
}

export interface RequestWithContext extends Request {
  requestId?: string;
  user?: AuthenticatedUser;
  rawBody?: Buffer;
}

export const ROLES_KEY = 'sutra_roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export function getJwtAccessSecret(): string {
  return process.env['JWT_ACCESS_SECRET'] || 'dev-only-jwt-access-secret-replace-in-prod-64chars';
}

export function getJwtRefreshSecret(): string {
  return process.env['JWT_REFRESH_SECRET'] || 'dev-only-jwt-refresh-secret-replace-in-prod-64chars';
}

@Injectable()
export class CorrelationMiddleware implements NestMiddleware {
  use(req: RequestWithContext, res: Response, next: NextFunction) {
    const incoming = req.header('x-request-id');
    const requestId = incoming && incoming.length <= 64 ? incoming : crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);
    next();
  }
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithContext>();
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Authentication required. Please sign in with your mobile number.',
        retryable: false,
      });
    }
    const token = authHeader.slice(7).trim();
    try {
      const payload = jwt.verify(token, getJwtAccessSecret()) as AuthenticatedUser;
      req.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException({
        code: 'TOKEN_INVALID_OR_EXPIRED',
        message: 'Session expired or invalid. Please refresh or sign in again.',
        retryable: false,
      });
    }
  }
}

@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithContext>();
    const authHeader = req.header('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      try {
        req.user = jwt.verify(authHeader.slice(7).trim(), getJwtAccessSecret()) as AuthenticatedUser;
      } catch {
        // Allow guest browsing when token is absent/expired
      }
    }
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;
    const req = context.switchToHttp().getRequest<RequestWithContext>();
    if (!req.user) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Authentication required',
        retryable: false,
      });
    }
    if (!required.includes(req.user.role)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'You do not have permission to access this operational resource.',
        retryable: false,
      });
    }
    return true;
  }
}
