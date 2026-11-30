import { createHmac } from 'node:crypto';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import type { ConfigService } from '@nestjs/config';
import { ApiException } from '../../common/api-exception.js';
import type { Env } from '../../config/env.js';
import { FacebookVerifier } from './facebook.verifier.js';
import { GoogleVerifier } from './google.verifier.js';

const config = (values: Partial<Env>) => ({ get: (k: keyof Env) => values[k] }) as unknown as ConfigService<Env, true>;

async function keyPair() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  return { privateKey, jwks: createLocalJWKSet({ keys: [jwk] }) };
}

const sign = (privateKey: CryptoKey, claims: Record<string, unknown>, iss: string, aud: string, exp = '5m') =>
  new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(iss).setAudience(aud).setIssuedAt().setExpirationTime(exp).sign(privateKey);

const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'resolved';
  } catch (e) {
    return e instanceof ApiException ? e.code : 'other';
  }
};

describe('GoogleVerifier (FR-AUTH-2)', () => {
  it('accepts a token from one of our client IDs and maps the profile', async () => {
    const { privateKey, jwks } = await keyPair();
    const v = new GoogleVerifier(config({ GOOGLE_CLIENT_IDS: ['ios-id', 'web-id'] }), jwks);
    const token = await sign(privateKey, { sub: 'g-123', email: 'Maya@Example.com', email_verified: true, name: 'Maya' }, 'https://accounts.google.com', 'ios-id');
    await expect(v.verify(token)).resolves.toEqual({
      provider: 'google',
      providerUserId: 'g-123',
      email: 'maya@example.com',
      emailVerified: true,
      name: 'Maya',
    });
  });

  it('rejects another app’s token, a wrong issuer, an expired token and a bad signature', async () => {
    const { privateKey, jwks } = await keyPair();
    const other = await keyPair();
    const v = new GoogleVerifier(config({ GOOGLE_CLIENT_IDS: ['ios-id'] }), jwks);
    const claims = { sub: 'g-1' };
    expect(await codeOf(v.verify(await sign(privateKey, claims, 'https://accounts.google.com', 'someone-else')))).toBe('INVALID_PROVIDER_TOKEN');
    expect(await codeOf(v.verify(await sign(privateKey, claims, 'https://evil.example', 'ios-id')))).toBe('INVALID_PROVIDER_TOKEN');
    expect(await codeOf(v.verify(await sign(privateKey, claims, 'accounts.google.com', 'ios-id', '-1m')))).toBe('INVALID_PROVIDER_TOKEN');
    expect(await codeOf(v.verify(await sign(other.privateKey, claims, 'accounts.google.com', 'ios-id')))).toBe('INVALID_PROVIDER_TOKEN');
  });

  it('treats an unverified Google email as unverified', async () => {
    const { privateKey, jwks } = await keyPair();
    const v = new GoogleVerifier(config({ GOOGLE_CLIENT_IDS: ['ios-id'] }), jwks);
    const token = await sign(privateKey, { sub: 'g-1', email: 'a@b.co', email_verified: false }, 'accounts.google.com', 'ios-id');
    expect((await v.verify(token)).emailVerified).toBe(false);
  });

  it('answers PROVIDER_NOT_CONFIGURED without client IDs', async () => {
    const v = new GoogleVerifier(config({ GOOGLE_CLIENT_IDS: [] }), null);
    expect(await codeOf(v.verify('x'.repeat(40)))).toBe('PROVIDER_NOT_CONFIGURED');
  });
});

describe('FacebookVerifier (FR-AUTH-3)', () => {
  const cfg = config({ FACEBOOK_APP_ID: 'app-1', FACEBOOK_APP_SECRET: 'secret-1' });

  it('verifies a Limited Login token and never trusts its email for linking', async () => {
    const { privateKey, jwks } = await keyPair();
    const v = new FacebookVerifier(cfg, jwks, null);
    const token = await sign(privateKey, { sub: 'fb-9', email: 'maya@example.com', name: 'Maya' }, 'https://www.facebook.com', 'app-1');
    await expect(v.verify({ authenticationToken: token })).resolves.toMatchObject({
      provider: 'facebook',
      providerUserId: 'fb-9',
      email: 'maya@example.com',
      emailVerified: false,
    });
  });

  it('verifies a classic access token with debug_token and appsecret_proof', async () => {
    const calls: string[] = [];
    const fakeFetch = (async (url: string) => {
      calls.push(url);
      const body = url.includes('debug_token')
        ? { data: { is_valid: true, app_id: 'app-1', user_id: 'fb-7' } }
        : { id: 'fb-7', name: 'Sam' };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;
    const v = new FacebookVerifier(cfg, null, fakeFetch);
    const token = 'EAA'.padEnd(40, 'x');
    await expect(v.verify({ accessToken: token })).resolves.toEqual({
      provider: 'facebook',
      providerUserId: 'fb-7',
      email: null,
      emailVerified: false,
      name: 'Sam',
    });
    const proof = createHmac('sha256', 'secret-1').update(token).digest('hex');
    expect(calls[1]).toContain(`appsecret_proof=${proof}`);
  });

  it('rejects an access token issued to a different app', async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ data: { is_valid: true, app_id: 'other-app', user_id: 'fb-7' } }))) as unknown as typeof fetch;
    const v = new FacebookVerifier(cfg, null, fakeFetch);
    expect(await codeOf(v.verify({ accessToken: 'EAA'.padEnd(40, 'x') }))).toBe('INVALID_PROVIDER_TOKEN');
  });

  it('answers PROVIDER_NOT_CONFIGURED without app credentials', async () => {
    const v = new FacebookVerifier(config({}), null, null);
    expect(await codeOf(v.verify({ accessToken: 'x'.repeat(40) }))).toBe('PROVIDER_NOT_CONFIGURED');
  });
});
