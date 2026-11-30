import { z } from 'zod';
import { MIN_AGE_YEARS } from '../constants';

/**
 * Request and response shapes for sign-in and onboarding (DESIGN.md §5.1,
 * §10.2). The API validates with these and the app types its client with them.
 */

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
export const VERIFICATION_CODE_LENGTH = 6;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'Enter a valid email address' }));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters`);

/** "YYYY-MM-DD". Only used for the age check; it's never stored (FR-AUTH-5). */
export const dateOfBirthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Enter a real date');

export const codeSchema = z
  .string()
  .trim()
  .regex(new RegExp(`^\\d{${VERIFICATION_CODE_LENGTH}}$`), `Enter the ${VERIFICATION_CODE_LENGTH}-digit code`);

/** Lowercase letters, digits and underscores, 3–20 characters, starting with a letter. */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,19}$/, 'Use 3–20 letters, numbers or underscores, starting with a letter');

export const displayNameSchema = z.string().trim().min(1, 'Enter a name').max(50, 'Use at most 50 characters');

/** Age in whole years on `today` (UTC) for a YYYY-MM-DD birth date. */
export function ageOn(dateOfBirth: string, today: Date = new Date()): number {
  const [y, m, d] = dateOfBirth.split('-').map(Number) as [number, number, number];
  let age = today.getUTCFullYear() - y;
  const beforeBirthday =
    today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

export const isOldEnough = (dateOfBirth: string, today?: Date) => ageOn(dateOfBirth, today) >= MIN_AGE_YEARS;

// ---------- Requests ----------

export const signupRequestSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  dateOfBirth: dateOfBirthSchema,
});

export const verifyEmailRequestSchema = z.object({ email: emailSchema, code: codeSchema });
export const resendCodeRequestSchema = z.object({ email: emailSchema });
export const loginRequestSchema = z.object({ email: emailSchema, password: z.string().min(1).max(PASSWORD_MAX) });
export const refreshRequestSchema = z.object({ refreshToken: z.string().min(20).max(200) });
export const logoutRequestSchema = refreshRequestSchema;
export const forgotPasswordRequestSchema = z.object({ email: emailSchema });
export const resetPasswordRequestSchema = z.object({
  email: emailSchema,
  code: codeSchema,
  newPassword: passwordSchema,
});

export const googleSignInRequestSchema = z.object({ idToken: z.string().min(20) });
/**
 * Facebook returns either a classic access token (Android, and iOS with
 * tracking allowed) or a Limited Login OIDC token (iOS default).
 */
export const facebookSignInRequestSchema = z
  .object({ accessToken: z.string().min(20).optional(), authenticationToken: z.string().min(20).optional() })
  .refine((v) => !!v.accessToken !== !!v.authenticationToken, 'Send exactly one of accessToken or authenticationToken');

export const onboardingRequestSchema = z.object({
  username: usernameSchema,
  displayName: displayNameSchema,
  /** Required only if the account hasn't passed the age check yet (social sign-ups). */
  dateOfBirth: dateOfBirthSchema.optional(),
});

// ---------- Responses ----------

export const userDtoSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  emailVerified: z.boolean(),
  username: z.string().nullable(),
  displayName: z.string().nullable(),
  providers: z.array(z.enum(['password', 'google', 'facebook'])),
  /** Whether the 13+ check is done. Email sign-ups do it at sign-up; social ones during onboarding. */
  ageVerified: z.boolean(),
  /** True until the user has picked a username and passed the age check (FR-AUTH-5, FR-AUTH-6). */
  needsOnboarding: z.boolean(),
  createdAt: z.string(),
});

export const authTokensSchema = z.object({
  accessToken: z.string(),
  /** Seconds until the access token expires. */
  expiresIn: z.number(),
  refreshToken: z.string(),
});

export const authResponseSchema = authTokensSchema.extend({ user: userDtoSchema });
export const signupResponseSchema = z.object({ email: z.string(), verificationRequired: z.literal(true) });
export const usernameAvailabilityResponseSchema = z.object({ username: z.string(), available: z.boolean() });

/** The API's error envelope (DESIGN.md §10.5). */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export const AUTH_ERROR_CODES = [
  'VALIDATION_FAILED',
  'EMAIL_TAKEN',
  'TOO_YOUNG',
  'INVALID_CREDENTIALS',
  'EMAIL_NOT_VERIFIED',
  'INVALID_CODE',
  'CODE_EXPIRED',
  'TOO_MANY_ATTEMPTS',
  'RATE_LIMITED',
  'INVALID_REFRESH_TOKEN',
  'REFRESH_TOKEN_REUSED',
  'UNAUTHORIZED',
  'PROVIDER_NOT_CONFIGURED',
  'INVALID_PROVIDER_TOKEN',
  'USERNAME_TAKEN',
  'ALREADY_ONBOARDED',
] as const;
export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

export type SignupRequest = z.infer<typeof signupRequestSchema>;
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;
export type OnboardingRequest = z.infer<typeof onboardingRequestSchema>;
export type FacebookSignInRequest = z.infer<typeof facebookSignInRequestSchema>;
export type UserDto = z.infer<typeof userDtoSchema>;
export type AuthTokens = z.infer<typeof authTokensSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type SignupResponse = z.infer<typeof signupResponseSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
