import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module.js';
import { AuthController, MeController, UsernameController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { EMAIL_CODE_MODEL, emailCodeSchema, SESSION_MODEL, sessionSchema } from './auth.schemas.js';
import { AuthService } from './auth.service.js';
import { CodesService } from './codes.service.js';
import { MailService } from './mail.service.js';
import { PasswordService } from './password.service.js';
import { RateLimiterService } from './rate-limiter.service.js';
import { FacebookVerifier } from './social/facebook.verifier.js';
import { GoogleVerifier } from './social/google.verifier.js';
import { FACEBOOK_JWKS, GOOGLE_JWKS, HTTP_FETCH } from './social/social.types.js';
import { TokensService } from './tokens.service.js';

@Module({
  imports: [
    UsersModule,
    MongooseModule.forFeature([
      { name: SESSION_MODEL, schema: sessionSchema },
      { name: EMAIL_CODE_MODEL, schema: emailCodeSchema },
    ]),
  ],
  controllers: [AuthController, MeController, UsernameController],
  providers: [
    AuthService,
    AuthGuard,
    CodesService,
    MailService,
    PasswordService,
    RateLimiterService,
    TokensService,
    GoogleVerifier,
    FacebookVerifier,
    // null → the verifiers use the providers' real published keys and global fetch. Tests override these.
    { provide: GOOGLE_JWKS, useValue: null },
    { provide: FACEBOOK_JWKS, useValue: null },
    { provide: HTTP_FETCH, useValue: null },
  ],
  exports: [AuthGuard, TokensService],
})
export class AuthModule {}
