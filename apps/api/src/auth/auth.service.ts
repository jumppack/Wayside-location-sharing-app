import { Injectable, Logger } from '@nestjs/common';
import {
  type AuthResponse,
  type FacebookSignInRequest,
  isOldEnough,
  type LoginRequest,
  MIN_AGE_YEARS,
  type OnboardingRequest,
  type ResetPasswordRequest,
  type SignupRequest,
  type SignupResponse,
  type UserDto,
  type VerifyEmailRequest,
} from '@wayside/shared';
import { Types } from 'mongoose';
import { ApiException } from '../common/api-exception.js';
import type { UserDocument } from '../users/user.schema.js';
import { UsersService } from '../users/users.service.js';
import { CodesService } from './codes.service.js';
import { MailService } from './mail.service.js';
import { PasswordService } from './password.service.js';
import { RateLimiterService } from './rate-limiter.service.js';
import { FacebookVerifier } from './social/facebook.verifier.js';
import { GoogleVerifier } from './social/google.verifier.js';
import { decideSocialAccount } from './social/link-decision.js';
import type { SocialProfile } from './social/social.types.js';
import { TokensService } from './tokens.service.js';

const tooYoung = () =>
  ApiException.forbidden('TOO_YOUNG', `You need to be at least ${MIN_AGE_YEARS} to use Wayside.`);
const invalidCredentials = () =>
  ApiException.unauthorized('INVALID_CREDENTIALS', "That email and password don't match. Try again.");

/** Sign-up, sign-in, sessions, password reset and onboarding (DESIGN.md §5.1, §10.2). */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly codes: CodesService,
    private readonly tokens: TokensService,
    private readonly mail: MailService,
    private readonly limiter: RateLimiterService,
    private readonly google: GoogleVerifier,
    private readonly facebook: FacebookVerifier,
  ) {}

  /** FR-AUTH-1, FR-AUTH-5. The date of birth is checked and then dropped. */
  async signup(req: SignupRequest, ip: string): Promise<SignupResponse> {
    await this.limiter.hit(`signup:ip:${ip}`, 10, 600);
    if (!isOldEnough(req.dateOfBirth)) throw tooYoung();

    let user = await this.users.findByEmail(req.email);
    if (user && (user.emailVerifiedAt || user.providers.length > 0)) {
      throw ApiException.conflict('EMAIL_TAKEN', 'An account with that email already exists. Sign in instead.');
    }
    const passwordHash = await this.passwords.hash(req.password);
    if (user) {
      // Never verified: let the person who controls the inbox start over.
      user.passwordHash = passwordHash;
      user.ageVerifiedAt = new Date();
      await user.save();
    } else {
      user = await this.users.create({ email: req.email, passwordHash, ageVerifiedAt: new Date() });
    }
    await this.sendCode(user, 'verify');
    return { email: req.email, verificationRequired: true };
  }

  async verifyEmail(req: VerifyEmailRequest): Promise<AuthResponse> {
    await this.limiter.hit(`verify:email:${req.email}`, 20, 600);
    const user = await this.users.findByEmail(req.email);
    if (!user) throw ApiException.badRequest('INVALID_CODE', "That code isn't right. Check the email or ask for a new one.");
    await this.codes.consume(user._id, 'verify', req.code);
    user.emailVerifiedAt = new Date();
    await user.save();
    return this.signIn(user);
  }

  /** Always succeeds from the caller's point of view, so it doesn't reveal which emails have accounts. */
  async resendVerification(email: string): Promise<void> {
    await this.limiter.hit(`resend:email:${email}`, 5, 3600);
    const user = await this.users.findByEmail(email);
    if (user && !user.emailVerifiedAt && user.passwordHash) await this.sendCode(user, 'verify');
  }

  async login(req: LoginRequest, ip: string): Promise<AuthResponse> {
    await this.limiter.hit(`login:ip:${ip}`, 30, 60);
    await this.limiter.hit(`login:email:${req.email}`, 10, 900);
    const user = await this.users.findByEmail(req.email);
    const ok = await this.passwords.verify(user?.passwordHash, req.password);
    if (!user || !ok || user.status !== 'active') throw invalidCredentials();
    if (!user.emailVerifiedAt) {
      await this.sendCode(user, 'verify');
      throw ApiException.forbidden('EMAIL_NOT_VERIFIED', 'Check your email for a code to finish signing up.', {
        email: req.email,
      });
    }
    return this.signIn(user);
  }

  async googleSignIn(idToken: string): Promise<AuthResponse> {
    return this.socialSignIn(await this.google.verify(idToken));
  }

  async facebookSignIn(req: FacebookSignInRequest): Promise<AuthResponse> {
    return this.socialSignIn(await this.facebook.verify(req));
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    const rotated = await this.tokens.rotate(refreshToken);
    const user = await this.users.findById(rotated.userId);
    if (!user || user.status !== 'active') {
      await this.tokens.revoke(rotated.refreshToken);
      throw ApiException.unauthorized('INVALID_REFRESH_TOKEN', 'Your session has expired. Sign in again.');
    }
    const { userId: _ignored, ...tokens } = rotated;
    return { ...tokens, user: this.users.toDto(user) };
  }

  logout(refreshToken: string) {
    return this.tokens.revoke(refreshToken);
  }

  /** FR-AUTH-7. Works for any account with a verified email, so social-only users can add a password. */
  async forgotPassword(email: string): Promise<void> {
    await this.limiter.hit(`forgot:email:${email}`, 5, 3600);
    const user = await this.users.findByEmail(email);
    if (user && user.emailVerifiedAt && user.status === 'active') await this.sendCode(user, 'reset');
  }

  /** Sets the new password, signs out every device, then signs in this one. */
  async resetPassword(req: ResetPasswordRequest): Promise<AuthResponse> {
    await this.limiter.hit(`reset:email:${req.email}`, 20, 600);
    const user = await this.users.findByEmail(req.email);
    if (!user) throw ApiException.badRequest('INVALID_CODE', "That code isn't right. Check the email or ask for a new one.");
    await this.codes.consume(user._id, 'reset', req.code);
    user.passwordHash = await this.passwords.hash(req.newPassword);
    await user.save();
    await this.tokens.revokeAllForUser(user._id);
    return this.signIn(user);
  }

  async me(userId: string): Promise<UserDto> {
    return this.users.toDto(await this.requireUser(userId));
  }

  /** FR-AUTH-6, plus the age check for social sign-ups (FR-AUTH-5). */
  async completeOnboarding(userId: string, req: OnboardingRequest): Promise<UserDto> {
    const user = await this.requireUser(userId);
    if (user.username && user.ageVerifiedAt) {
      throw ApiException.conflict('ALREADY_ONBOARDED', "You've already finished setting up your account.");
    }
    if (!user.ageVerifiedAt) {
      if (!req.dateOfBirth) {
        throw ApiException.badRequest('VALIDATION_FAILED', 'Enter your date of birth', {
          fields: [{ path: 'dateOfBirth', message: 'Enter your date of birth' }],
        });
      }
      if (!isOldEnough(req.dateOfBirth)) {
        // We can't keep an account for someone under 13: remove it entirely.
        await this.deleteAccountNow(user._id);
        throw tooYoung();
      }
      user.ageVerifiedAt = new Date();
    }
    await this.users.setProfile(user, req.username, req.displayName);
    return this.users.toDto(user);
  }

  usernameAvailable(username: string, userId?: string) {
    return this.users.isUsernameAvailable(username, userId);
  }

  // ---------- internals ----------

  private async socialSignIn(profile: SocialProfile): Promise<AuthResponse> {
    const [byProvider, byEmail] = await Promise.all([
      this.users.findByProvider(profile.provider, profile.providerUserId),
      profile.email ? this.users.findByEmail(profile.email) : Promise.resolve(null),
    ]);
    const asAccount = (doc: UserDocument | null) =>
      doc ? { doc, emailVerified: !!doc.emailVerifiedAt, hasPassword: !!doc.passwordHash } : null;
    const decision = decideSocialAccount(profile, asAccount(byProvider), asAccount(byEmail));

    let user: UserDocument;
    if (decision.action === 'sign-in') {
      user = decision.user.doc;
    } else if (decision.action === 'link') {
      user = decision.user.doc;
      if (decision.takeOver) {
        this.logger.warn(`Unverified account ${user._id.toString()} taken over by verified ${profile.provider} sign-in`);
        user.passwordHash = null;
        user.emailVerifiedAt = new Date();
        await this.tokens.revokeAllForUser(user._id);
        await this.codes.deleteAllForUser(user._id);
      }
      // Mongoose casts the plain object into a sub-document.
      user.providers.push({ provider: profile.provider, providerUserId: profile.providerUserId, linkedAt: new Date() } as (typeof user.providers)[number]);
      await user.save();
    } else {
      user = await this.users.create({
        email: decision.email,
        emailVerifiedAt: decision.email ? new Date() : null,
        displayName: profile.name,
        providers: [{ provider: profile.provider, providerUserId: profile.providerUserId, linkedAt: new Date() }],
      });
    }
    if (user.status !== 'active') throw invalidCredentials();
    return this.signIn(user);
  }

  private async signIn(user: UserDocument): Promise<AuthResponse> {
    const tokens = await this.tokens.issue(user._id);
    return { ...tokens, user: this.users.toDto(user) };
  }

  private async sendCode(user: UserDocument, purpose: 'verify' | 'reset') {
    const code = await this.codes.issue(user._id, purpose);
    if (!code || !user.email) return; // still inside the resend cooldown
    if (purpose === 'verify') await this.mail.sendVerificationCode(user.email, code);
    else await this.mail.sendPasswordResetCode(user.email, code);
  }

  private async requireUser(userId: string): Promise<UserDocument> {
    const user = Types.ObjectId.isValid(userId) ? await this.users.findById(userId) : null;
    if (!user || user.status !== 'active') throw ApiException.unauthorized('UNAUTHORIZED', 'Sign in to continue.');
    return user;
  }

  /** Immediate removal for the under-13 case. Full account deletion (FR-ACC-4) arrives in M6. */
  private async deleteAccountNow(userId: Types.ObjectId) {
    await Promise.all([this.tokens.deleteAllForUser(userId), this.codes.deleteAllForUser(userId)]);
    await this.users.deleteById(userId);
  }
}
