import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ApiException } from '../../common/api-exception.js';
import type { Env } from '../../config/env.js';
import { GOOGLE_JWKS, type KeySet, type SocialProfile } from './social.types.js';

const GOOGLE_CERTS = new URL('https://www.googleapis.com/oauth2/v3/certs');
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/**
 * Verifies a Google ID token from native Google Sign-In (FR-AUTH-2): the
 * signature against Google's published keys, the issuer, expiry, and that it
 * was issued to one of our OAuth client IDs.
 */
@Injectable()
export class GoogleVerifier {
  private readonly clientIds: string[];
  private readonly keys: KeySet;

  constructor(config: ConfigService<Env, true>, @Optional() @Inject(GOOGLE_JWKS) keys?: KeySet | null) {
    this.clientIds = config.get('GOOGLE_CLIENT_IDS', { infer: true });
    this.keys = keys ?? createRemoteJWKSet(GOOGLE_CERTS);
  }

  get configured() {
    return this.clientIds.length > 0;
  }

  async verify(idToken: string): Promise<SocialProfile> {
    if (!this.configured) {
      throw ApiException.badRequest('PROVIDER_NOT_CONFIGURED', "Google sign-in isn't set up on this server yet.");
    }
    try {
      const { payload } = await jwtVerify(idToken, this.keys, { issuer: GOOGLE_ISSUERS, audience: this.clientIds });
      if (typeof payload.sub !== 'string') throw new Error('missing sub');
      const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
      return {
        provider: 'google',
        providerUserId: payload.sub,
        email,
        emailVerified: !!email && payload.email_verified === true,
        name: typeof payload.name === 'string' ? payload.name : null,
      };
    } catch {
      throw ApiException.unauthorized('INVALID_PROVIDER_TOKEN', "We couldn't verify your Google sign-in. Try again.");
    }
  }
}
