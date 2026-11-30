import type { JWTVerifyGetKey } from 'jose';
import type { SocialProvider } from '../../users/user.schema.js';

/** What a provider tells us about the person, after its token has been verified. */
export interface SocialProfile {
  provider: SocialProvider;
  providerUserId: string;
  email: string | null;
  /** Only a provider-verified email can be used to link to an existing account (FR-AUTH-4). */
  emailVerified: boolean;
  name: string | null;
}

/** Injection tokens, so tests can substitute local keys and a fake HTTP client. */
export const GOOGLE_JWKS = Symbol('GOOGLE_JWKS');
export const FACEBOOK_JWKS = Symbol('FACEBOOK_JWKS');
export const HTTP_FETCH = Symbol('HTTP_FETCH');

export type KeySet = JWTVerifyGetKey;
export type Fetch = typeof fetch;
