import { createHmac } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ApiException } from '../../common/api-exception.js';
import type { Env } from '../../config/env.js';
import { FACEBOOK_JWKS, type Fetch, HTTP_FETCH, type KeySet, type SocialProfile } from './social.types.js';

const GRAPH = 'https://graph.facebook.com';
const LIMITED_LOGIN_JWKS = new URL('https://limited.facebook.com/.well-known/oauth/openid/jwks/');
const LIMITED_LOGIN_ISSUERS = ['https://www.facebook.com', 'https://limited.facebook.com'];

/**
 * Verifies Facebook Login (FR-AUTH-3), which arrives in one of two forms:
 * - a classic **access token**: checked with Graph `debug_token` (it must
 *   belong to our app), then the profile is read from `/me` with an
 *   `appsecret_proof`;
 * - a **Limited Login** OIDC token (iOS default): a JWT checked against
 *   Facebook's published keys, with our app ID as the audience.
 *
 * Facebook emails are treated as **unverified** for account linking. A
 * Facebook sign-in never takes over an existing email account; that needs a
 * provider that confirms email ownership (DESIGN.md §10.2).
 */
@Injectable()
export class FacebookVerifier {
  private readonly appId?: string;
  private readonly appSecret?: string;
  private readonly keys: KeySet;
  private readonly fetch: Fetch;

  constructor(
    config: ConfigService<Env, true>,
    @Optional() @Inject(FACEBOOK_JWKS) keys?: KeySet | null,
    @Optional() @Inject(HTTP_FETCH) fetchImpl?: Fetch | null,
  ) {
    this.appId = config.get('FACEBOOK_APP_ID', { infer: true }) || undefined;
    this.appSecret = config.get('FACEBOOK_APP_SECRET', { infer: true }) || undefined;
    this.keys = keys ?? createRemoteJWKSet(LIMITED_LOGIN_JWKS);
    this.fetch = fetchImpl ?? fetch;
  }

  get configured() {
    return !!this.appId && !!this.appSecret;
  }

  async verify(input: { accessToken?: string; authenticationToken?: string }): Promise<SocialProfile> {
    if (!this.configured) {
      throw ApiException.badRequest('PROVIDER_NOT_CONFIGURED', "Facebook sign-in isn't set up on this server yet.");
    }
    try {
      return input.authenticationToken
        ? await this.verifyLimitedLogin(input.authenticationToken)
        : await this.verifyAccessToken(input.accessToken!);
    } catch (e) {
      if (e instanceof ApiException) throw e;
      throw ApiException.unauthorized('INVALID_PROVIDER_TOKEN', "We couldn't verify your Facebook sign-in. Try again.");
    }
  }

  private async verifyLimitedLogin(token: string): Promise<SocialProfile> {
    const { payload } = await jwtVerify(token, this.keys, { issuer: LIMITED_LOGIN_ISSUERS, audience: this.appId! });
    if (typeof payload.sub !== 'string') throw new Error('missing sub');
    return {
      provider: 'facebook',
      providerUserId: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
      emailVerified: false,
      name: typeof payload.name === 'string' ? payload.name : null,
    };
  }

  private async verifyAccessToken(token: string): Promise<SocialProfile> {
    const appToken = `${this.appId}|${this.appSecret}`;
    const debug = await this.getJson<{ data?: { is_valid?: boolean; app_id?: string; user_id?: string } }>(
      `${GRAPH}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appToken)}`,
    );
    const data = debug.data;
    if (!data?.is_valid || data.app_id !== this.appId || !data.user_id) throw new Error('token not valid for this app');

    const proof = createHmac('sha256', this.appSecret!).update(token).digest('hex');
    const me = await this.getJson<{ id?: string; name?: string; email?: string }>(
      `${GRAPH}/me?fields=id,name,email&access_token=${encodeURIComponent(token)}&appsecret_proof=${proof}`,
    );
    if (me.id !== data.user_id) throw new Error('profile does not match token');
    return {
      provider: 'facebook',
      providerUserId: me.id,
      email: me.email ? me.email.toLowerCase() : null,
      emailVerified: false,
      name: me.name ?? null,
    };
  }

  private async getJson<T>(url: string): Promise<T> {
    const res = await this.fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`graph ${res.status}`);
    return (await res.json()) as T;
  }
}
