import { Body, Controller, Get, HttpCode, HttpStatus, Ip, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  facebookSignInRequestSchema,
  type FacebookSignInRequest,
  forgotPasswordRequestSchema,
  googleSignInRequestSchema,
  loginRequestSchema,
  type LoginRequest,
  logoutRequestSchema,
  onboardingRequestSchema,
  type OnboardingRequest,
  refreshRequestSchema,
  resendCodeRequestSchema,
  resetPasswordRequestSchema,
  type ResetPasswordRequest,
  signupRequestSchema,
  type SignupRequest,
  usernameSchema,
  verifyEmailRequestSchema,
  type VerifyEmailRequest,
} from '@wayside/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AuthGuard, CurrentAuth } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import type { AccessClaims } from './tokens.service.js';

const zod = <T>(schema: z.ZodType<T>) => new ZodValidationPipe(schema);

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Create an email account and send a verification code (FR-AUTH-1)' })
  signup(@Body(zod(signupRequestSchema)) body: SignupRequest, @Ip() ip: string) {
    return this.auth.signup(body, ip);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm the email with the 6-digit code; signs in' })
  verifyEmail(@Body(zod(verifyEmailRequestSchema)) body: VerifyEmailRequest) {
    return this.auth.verifyEmail(body);
  }

  @Post('verify-email/resend')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resend(@Body(zod(resendCodeRequestSchema)) body: { email: string }) {
    await this.auth.resendVerification(body.email);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body(zod(loginRequestSchema)) body: LoginRequest, @Ip() ip: string) {
    return this.auth.login(body, ip);
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with a Google ID token (FR-AUTH-2)' })
  google(@Body(zod(googleSignInRequestSchema)) body: { idToken: string }) {
    return this.auth.googleSignIn(body.idToken);
  }

  @Post('facebook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with a Facebook access token or Limited Login token (FR-AUTH-3)' })
  facebook(@Body(zod(facebookSignInRequestSchema)) body: FacebookSignInRequest) {
    return this.auth.facebookSignIn(body);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate a refresh token (reuse revokes the whole session)' })
  refresh(@Body(zod(refreshRequestSchema)) body: { refreshToken: string }) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Body(zod(logoutRequestSchema)) body: { refreshToken: string }) {
    await this.auth.logout(body.refreshToken);
  }

  @Post('password/forgot')
  @HttpCode(HttpStatus.NO_CONTENT)
  async forgot(@Body(zod(forgotPasswordRequestSchema)) body: { email: string }) {
    await this.auth.forgotPassword(body.email);
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set a new password with the emailed code (FR-AUTH-7); signs out other devices' })
  reset(@Body(zod(resetPasswordRequestSchema)) body: ResetPasswordRequest) {
    return this.auth.resetPassword(body);
  }
}

@ApiTags('me')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('me')
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  me(@CurrentAuth() claims: AccessClaims) {
    return this.auth.me(claims.userId);
  }

  @Post('onboarding')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pick a username and display name; age check for social sign-ups (FR-AUTH-5, -6)' })
  onboarding(@CurrentAuth() claims: AccessClaims, @Body(zod(onboardingRequestSchema)) body: OnboardingRequest) {
    return this.auth.completeOnboarding(claims.userId, body);
  }
}

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('users')
export class UsernameController {
  constructor(private readonly auth: AuthService) {}

  @Get('username-available')
  async available(@CurrentAuth() claims: AccessClaims, @Query('username', zod(usernameSchema)) username: string) {
    return { username, available: await this.auth.usernameAvailable(username, claims.userId) };
  }
}
