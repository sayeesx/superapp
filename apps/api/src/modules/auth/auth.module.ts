import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import {
  OtpRequestSchema,
  OtpVerifySchema,
  RefreshTokenSchema,
  SavedLocationCreateSchema,
  UpdateProfileSchema,
  type OtpRequestDto,
  type OtpVerifyDto,
  type SavedLocationCreateDto,
  type UpdateProfileDto,
} from '@sutra/contracts';
import {
  getJwtAccessSecret,
  getJwtRefreshSecret,
  JwtAuthGuard,
  type AuthenticatedUser,
  type RequestWithContext,
} from '../../common/auth.guard';
import { sha256Hex } from '../../common/crypto.util';
import { ZodValidationPipe } from '../../common/http.util';
import { PrismaService } from '../../prisma/prisma.module';

const OTP_TTL_MS = 5 * 60_000;
const MAX_OTP_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  private readonly otpRateWindow = new Map<string, number[]>();

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async requestOtp(dto: OtpRequestDto) {
    const now = Date.now();
    const history = (this.otpRateWindow.get(dto.phoneE164) || []).filter((t) => now - t < 60_000);
    if (history.length >= 10) {
      throw new BadRequestException({
        code: 'OTP_RATE_LIMITED',
        message: 'Too many OTP requests. Please wait a minute before trying again.',
        retryable: true,
      });
    }
    history.push(now);
    this.otpRateWindow.set(dto.phoneE164, history);

    const isProd = process.env['APP_ENV'] === 'PRODUCTION';
    const otpCode = isProd
      ? String(crypto.randomInt(100000, 999999))
      : '123456'; // Deterministic sandbox OTP in non-production environments only

    const expiresAt = new Date(now + OTP_TTL_MS);
    await this.prisma.otpChallenge.create({
      data: {
        phoneE164: dto.phoneE164,
        codeHash: sha256Hex(otpCode),
        expiresAt,
      },
    });

    return {
      sent: true,
      phoneMasked: `${dto.phoneE164.slice(0, 5)}*****${dto.phoneE164.slice(-2)}`,
      expiresAt: expiresAt.toISOString(),
      sandboxHint: isProd
        ? undefined
        : 'Sandbox/Dev OTP mode active: use code 123456 (never enabled in PRODUCTION).',
    };
  }

  async verifyOtp(dto: OtpVerifyDto) {
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        phoneE164: dto.phoneE164,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge || challenge.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException({
        code: 'OTP_EXPIRED',
        message: 'OTP has expired or was not requested. Please request a new code.',
        retryable: false,
      });
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      throw new UnauthorizedException({
        code: 'OTP_ATTEMPTS_EXCEEDED',
        message: 'Maximum OTP attempts exceeded. Please request a fresh code.',
        retryable: false,
      });
    }

    const valid = challenge.codeHash === sha256Hex(dto.otpCode);
    if (!valid) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException({
        code: 'OTP_INVALID',
        message: 'Invalid OTP code. Please verify and try again.',
        retryable: false,
      });
    }

    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    let user = await this.prisma.user.findUnique({ where: { phoneE164: dto.phoneE164 } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          phoneE164: dto.phoneE164,
          displayName: dto.displayName?.trim() || 'Sutra Traveller',
          role: 'CUSTOMER',
          preferredLocale: 'en-IN',
        },
      });
    }

    const tokens = await this.issueTokens(
      {
        sub: user.id,
        phoneE164: user.phoneE164,
        role: user.role,
        displayName: user.displayName,
      },
      dto.deviceId,
    );

    return {
      ...tokens,
      user: {
        id: user.id,
        phoneE164: user.phoneE164,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        preferredLocale: user.preferredLocale,
      },
    };
  }

  private async issueTokens(payload: AuthenticatedUser, deviceId?: string) {
    const accessToken = jwt.sign(payload, getJwtAccessSecret(), { expiresIn: '2h' });
    const rawRefresh = `${crypto.randomUUID()}.${crypto.randomBytes(32).toString('hex')}`;
    const refreshToken = jwt.sign(
      { sub: payload.sub, jti: rawRefresh },
      getJwtRefreshSecret(),
      { expiresIn: '14d' },
    );
    await this.prisma.userSession.create({
      data: {
        userId: payload.sub,
        refreshTokenHash: sha256Hex(refreshToken),
        deviceId: deviceId || 'web-client',
        expiresAt: new Date(Date.now() + 14 * 86_400_000),
      },
    });
    return { accessToken, refreshToken, tokenType: 'Bearer', expiresInSeconds: 7200 };
  }

  async refresh(refreshToken: string) {
    const hash = sha256Hex(refreshToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: true },
    });

    if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Session has been revoked or expired. Please sign in again.',
        retryable: false,
      });
    }

    // Rotate refresh token
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(
      {
        sub: session.user.id,
        phoneE164: session.user.phoneE164,
        role: session.user.role,
        displayName: session.user.displayName,
      },
      session.deviceId ?? undefined,
    );
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      await this.prisma.userSession.updateMany({
        where: { userId, refreshTokenHash: sha256Hex(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      await this.prisma.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { loggedOut: true };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { savedLocations: { orderBy: { createdAt: 'desc' } } },
    });
    if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    return {
      id: user.id,
      phoneE164: user.phoneE164,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      status: user.status,
      preferredLocale: user.preferredLocale,
      travelPreferences: user.travelPreferencesJson ?? { seatPreference: 'ANY', mealPreference: 'ANY', defaultCity: 'Kochi' },
      notificationPreferences: user.notificationPreferencesJson ?? { bookingUpdates: true, priceAlerts: true, promotionalOffers: false },
      privacySettings: user.privacySettingsJson ?? { shareLocationForDiscovery: false, analyticsConsent: true },
      savedLocations: user.savedLocations,
      createdAt: user.createdAt,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        displayName: dto.displayName,
        email: dto.email === '' ? null : dto.email,
        preferredLocale: dto.preferredLocale,
        travelPreferencesJson: dto.travelPreferences as object | undefined,
        notificationPreferencesJson: dto.notificationPreferences as object | undefined,
        privacySettingsJson: dto.privacySettings as object | undefined,
      },
    });
    return this.getProfile(updated.id);
  }

  async addSavedLocation(userId: string, dto: SavedLocationCreateDto) {
    return this.prisma.savedLocation.create({
      data: { userId, ...dto },
    });
  }

  async deleteSavedLocation(userId: string, locationId: string) {
    const res = await this.prisma.savedLocation.deleteMany({
      where: { id: locationId, userId },
    });
    if (res.count === 0) {
      throw new NotFoundException({ code: 'LOCATION_NOT_FOUND', message: 'Saved location not found' });
    }
    return { deleted: true };
  }
}

@ApiTags('Authentication & Profile')
@Controller()
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post('auth/otp/request')
  requestOtp(@Body(new ZodValidationPipe(OtpRequestSchema)) body: OtpRequestDto) {
    return this.authService.requestOtp(body);
  }

  @Post('auth/otp/verify')
  verifyOtp(@Body(new ZodValidationPipe(OtpVerifySchema)) body: OtpVerifyDto) {
    return this.authService.verifyOtp(body);
  }

  @Post('auth/refresh')
  refresh(@Body(new ZodValidationPipe(RefreshTokenSchema)) body: { refreshToken: string }) {
    return this.authService.refresh(body.refreshToken);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('auth/logout')
  logout(@Req() req: RequestWithContext, @Body() body?: { refreshToken?: string }) {
    return this.authService.logout(req.user!.sub, body?.refreshToken);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMe(@Req() req: RequestWithContext) {
    return this.authService.getProfile(req.user!.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('me')
  patchMe(
    @Req() req: RequestWithContext,
    @Body(new ZodValidationPipe(UpdateProfileSchema)) body: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(req.user!.sub, body);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('me/locations')
  addLocation(
    @Req() req: RequestWithContext,
    @Body(new ZodValidationPipe(SavedLocationCreateSchema)) body: SavedLocationCreateDto,
  ) {
    return this.authService.addSavedLocation(req.user!.sub, body);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete('me/locations/:locationId')
  deleteLocation(@Req() req: RequestWithContext, @Param('locationId') locationId: string) {
    return this.authService.deleteSavedLocation(req.user!.sub, locationId);
  }
}

@Module({
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
