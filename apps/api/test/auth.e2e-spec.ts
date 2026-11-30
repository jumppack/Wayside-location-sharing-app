import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { authResponseSchema, userDtoSchema } from '@wayside/shared';
import { Redis } from 'ioredis';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import mongoose from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';

/**
 * End-to-end auth flows (DESIGN.md §5.1, §10.2) against the real local services
 * (`pnpm infra:up`). Uses its own database and Redis DB, and reads the real
 * verification emails out of Mailpit.
 */
const MONGO_URI = 'mongodb://localhost:27017/wayside_test?replicaSet=rs0&directConnection=true';
const REDIS_URL = 'redis://localhost:6379/1';
const MAILPIT = 'http://localhost:8025/api/v1';
const GOOGLE_CLIENT_ID = 'test-ios-client.apps.googleusercontent.com';

process.env.MONGO_URI = MONGO_URI;
process.env.REDIS_URL = REDIS_URL;
process.env.GOOGLE_CLIENT_IDS = GOOGLE_CLIENT_ID;
process.env.NODE_ENV = 'test';

let app: INestApplication<App>;
let googleKey: CryptoKey;
const run = Date.now().toString(36);
const email = (name: string) => `${name}-${run}@example.com`;
const PASSWORD = 'correct horse battery';

async function latestCode(to: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const search = (await (await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as {
      messages: { ID: string }[];
    };
    const id = search.messages[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${MAILPIT}/message/${id}`)).json()) as { Text: string };
      const code = /\b(\d{6})\b/.exec(msg.Text)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`no code emailed to ${to}`);
}

const api = () => request(app.getHttpServer());

async function signupAndVerify(address: string) {
  await api().post('/v1/auth/signup').send({ email: address, password: PASSWORD, dateOfBirth: '1995-06-15' }).expect(202);
  const res = await api().post('/v1/auth/verify-email').send({ email: address, code: await latestCode(address) }).expect(200);
  return authResponseSchema.parse(res.body);
}

const googleToken = (claims: Record<string, unknown>) =>
  new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer('https://accounts.google.com')
    .setAudience(GOOGLE_CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(googleKey);

beforeAll(async () => {
  // Clean slate: test database, rate-limit counters and caught emails.
  const conn = await mongoose.createConnection(MONGO_URI).asPromise();
  await conn.dropDatabase();
  await conn.close();
  const redis = new Redis(REDIS_URL);
  await redis.flushdb();
  redis.disconnect();
  await fetch(`${MAILPIT}/messages`, { method: 'DELETE' });

  const { publicKey, privateKey } = await generateKeyPair('RS256');
  googleKey = privateKey;
  const jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256' }] });

  // Import after setting env: ConfigModule reads it when the module loads.
  const { AppModule } = await import('../src/app.module.js');
  const { configureApp } = await import('../src/app.setup.js');
  const { GOOGLE_JWKS } = await import('../src/auth/social/social.types.js');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GOOGLE_JWKS)
    .useValue(jwks)
    .compile();
  app = configureApp(moduleRef.createNestApplication());
  await app.init();
});

// Each test starts with fresh rate-limit counters; the rate-limit test exercises the limit within one test.
let redis: Redis;
beforeEach(async () => {
  redis ??= new Redis(REDIS_URL);
  await redis.flushdb();
});

afterAll(async () => {
  redis?.disconnect();
  await app?.close();
});

describe('email sign-up (FR-AUTH-1, FR-AUTH-5)', () => {
  it('signs up, rejects a wrong code, then verifies and signs in', async () => {
    const address = email('maya');
    await api().post('/v1/auth/signup').send({ email: address, password: PASSWORD, dateOfBirth: '1995-06-15' }).expect(202);
    const wrong = await api().post('/v1/auth/verify-email').send({ email: address, code: '000000' }).expect(400);
    expect(wrong.body.error.code).toBe('INVALID_CODE');

    const res = await api().post('/v1/auth/verify-email').send({ email: address, code: await latestCode(address) }).expect(200);
    const body = authResponseSchema.parse(res.body);
    expect(body.user).toMatchObject({ email: address, emailVerified: true, providers: ['password'], needsOnboarding: true });
  });

  it('refuses under-13s and creates nothing', async () => {
    const address = email('kid');
    const res = await api().post('/v1/auth/signup').send({ email: address, password: PASSWORD, dateOfBirth: '2020-01-01' }).expect(403);
    expect(res.body.error.code).toBe('TOO_YOUNG');
    const login = await api().post('/v1/auth/login').send({ email: address, password: PASSWORD }).expect(401);
    expect(login.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects a second sign-up for a verified email', async () => {
    const address = email('dup');
    await signupAndVerify(address);
    const res = await api().post('/v1/auth/signup').send({ email: address, password: PASSWORD, dateOfBirth: '1990-01-01' }).expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns field errors in the standard envelope', async () => {
    const res = await api().post('/v1/auth/signup').send({ email: 'nope', password: 'short', dateOfBirth: 'x' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.error.details.fields.length).toBeGreaterThan(0);
  });
});

describe('sign-in and sessions (FR-AUTH-8, NFR-4)', () => {
  it('rejects a wrong password and asks unverified accounts to verify', async () => {
    const verified = email('login');
    await signupAndVerify(verified);
    const bad = await api().post('/v1/auth/login').send({ email: verified, password: 'not the password' }).expect(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
    await api().post('/v1/auth/login').send({ email: verified, password: PASSWORD }).expect(200);

    const pending = email('pending');
    await api().post('/v1/auth/signup').send({ email: pending, password: PASSWORD, dateOfBirth: '1990-01-01' }).expect(202);
    const res = await api().post('/v1/auth/login').send({ email: pending, password: PASSWORD }).expect(403);
    expect(res.body.error).toMatchObject({ code: 'EMAIL_NOT_VERIFIED', details: { email: pending } });
  });

  it('protects /me with the access token', async () => {
    const { accessToken, user } = await signupAndVerify(email('me'));
    const me = await api().get('/v1/me').set('Authorization', `Bearer ${accessToken}`).expect(200);
    expect(userDtoSchema.parse(me.body).id).toBe(user.id);
    const anon = await api().get('/v1/me').expect(401);
    expect(anon.body.error.code).toBe('UNAUTHORIZED');
    await api().get('/v1/me').set('Authorization', 'Bearer not-a-jwt').expect(401);
  });

  it('rotates refresh tokens and revokes the session when an old one is replayed', async () => {
    const first = await signupAndVerify(email('rotate'));
    const second = authResponseSchema.parse((await api().post('/v1/auth/refresh').send({ refreshToken: first.refreshToken }).expect(200)).body);
    expect(second.refreshToken).not.toBe(first.refreshToken);

    const replay = await api().post('/v1/auth/refresh').send({ refreshToken: first.refreshToken }).expect(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');
    // The replay revoked the whole family, including the newest token.
    await api().post('/v1/auth/refresh').send({ refreshToken: second.refreshToken }).expect(401);
  });

  it('signs out one device', async () => {
    const { refreshToken } = await signupAndVerify(email('logout'));
    await api().post('/v1/auth/logout').send({ refreshToken }).expect(204);
    await api().post('/v1/auth/refresh').send({ refreshToken }).expect(401);
  });

  it('rate-limits repeated sign-in attempts for one email', async () => {
    const address = email('limited');
    await signupAndVerify(address);
    let last = 0;
    for (let i = 0; i < 11; i++) {
      last = (await api().post('/v1/auth/login').send({ email: address, password: 'wrong password!' })).status;
    }
    expect(last).toBe(429);
  });
});

describe('password reset (FR-AUTH-7)', () => {
  it('resets with the emailed code, signs out other devices and swaps the password', async () => {
    const address = email('reset');
    const old = await signupAndVerify(address);
    await fetch(`${MAILPIT}/messages`, { method: 'DELETE' });

    await api().post('/v1/auth/password/forgot').send({ email: address }).expect(204);
    const res = await api()
      .post('/v1/auth/password/reset')
      .send({ email: address, code: await latestCode(address), newPassword: 'a brand new password' })
      .expect(200);
    authResponseSchema.parse(res.body);

    await api().post('/v1/auth/refresh').send({ refreshToken: old.refreshToken }).expect(401);
    await api().post('/v1/auth/login').send({ email: address, password: PASSWORD }).expect(401);
    await api().post('/v1/auth/login').send({ email: address, password: 'a brand new password' }).expect(200);
  });

  it("doesn't reveal whether an email has an account", async () => {
    await api().post('/v1/auth/password/forgot').send({ email: email('nobody') }).expect(204);
  });
});

describe('onboarding (FR-AUTH-6)', () => {
  it('checks availability, sets the profile once, and rejects a taken username', async () => {
    const a = await signupAndVerify(email('onb-a'));
    const b = await signupAndVerify(email('onb-b'));
    const username = `maya_${run}`.slice(0, 20);
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

    const avail = await api().get(`/v1/users/username-available?username=${username}`).set(auth(a.accessToken)).expect(200);
    expect(avail.body.available).toBe(true);

    const done = await api().post('/v1/me/onboarding').set(auth(a.accessToken)).send({ username, displayName: 'Maya' }).expect(200);
    expect(done.body).toMatchObject({ username, displayName: 'Maya', needsOnboarding: false });

    const again = await api().post('/v1/me/onboarding').set(auth(a.accessToken)).send({ username, displayName: 'Maya' }).expect(409);
    expect(again.body.error.code).toBe('ALREADY_ONBOARDED');

    const taken = await api().post('/v1/me/onboarding').set(auth(b.accessToken)).send({ username, displayName: 'B' }).expect(409);
    expect(taken.body.error.code).toBe('USERNAME_TAKEN');
  });
});

describe('Google sign-in (FR-AUTH-2, FR-AUTH-4)', () => {
  it('creates an account, then signs the same person in again', async () => {
    const idToken = await googleToken({ sub: `g-new-${run}`, email: email('gnew'), email_verified: true, name: 'Gee' });
    const first = authResponseSchema.parse((await api().post('/v1/auth/google').send({ idToken }).expect(200)).body);
    expect(first.user).toMatchObject({ providers: ['google'], displayName: 'Gee', emailVerified: true, needsOnboarding: true });
    const again = authResponseSchema.parse((await api().post('/v1/auth/google').send({ idToken }).expect(200)).body);
    expect(again.user.id).toBe(first.user.id);
  });

  it('links to an existing verified email account', async () => {
    const address = email('glink');
    const existing = await signupAndVerify(address);
    const idToken = await googleToken({ sub: `g-link-${run}`, email: address, email_verified: true });
    const res = authResponseSchema.parse((await api().post('/v1/auth/google').send({ idToken }).expect(200)).body);
    expect(res.user.id).toBe(existing.user.id);
    expect(res.user.providers.sort()).toEqual(['google', 'password']);
  });

  it('takes over an unverified account and removes its password (pre-hijacking)', async () => {
    const address = email('ghijack');
    await api().post('/v1/auth/signup').send({ email: address, password: PASSWORD, dateOfBirth: '1990-01-01' }).expect(202);
    const idToken = await googleToken({ sub: `g-hijack-${run}`, email: address, email_verified: true });
    const res = authResponseSchema.parse((await api().post('/v1/auth/google').send({ idToken }).expect(200)).body);
    expect(res.user.providers).toEqual(['google']);
    await api().post('/v1/auth/login').send({ email: address, password: PASSWORD }).expect(401);
  });

  it('asks social sign-ups for their age during onboarding, and removes under-13 accounts', async () => {
    const idToken = await googleToken({ sub: `g-kid-${run}`, email: email('gkid'), email_verified: true });
    const res = authResponseSchema.parse((await api().post('/v1/auth/google').send({ idToken }).expect(200)).body);
    const auth = { Authorization: `Bearer ${res.accessToken}` };
    const missing = await api().post('/v1/me/onboarding').set(auth).send({ username: `kid_${run}`.slice(0, 20), displayName: 'K' }).expect(400);
    expect(missing.body.error.code).toBe('VALIDATION_FAILED');
    const young = await api()
      .post('/v1/me/onboarding')
      .set(auth)
      .send({ username: `kid_${run}`.slice(0, 20), displayName: 'K', dateOfBirth: '2019-05-05' })
      .expect(403);
    expect(young.body.error.code).toBe('TOO_YOUNG');
    await api().get('/v1/me').set(auth).expect(401);
  });

  it('rejects a token for another app', async () => {
    const forged = await new SignJWT({ sub: 'x' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuer('https://accounts.google.com')
      .setAudience('someone-elses-client')
      .setExpirationTime('5m')
      .sign(googleKey);
    const res = await api().post('/v1/auth/google').send({ idToken: forged }).expect(401);
    expect(res.body.error.code).toBe('INVALID_PROVIDER_TOKEN');
  });
});

describe('Facebook sign-in', () => {
  it('answers PROVIDER_NOT_CONFIGURED until app credentials are set', async () => {
    const res = await api().post('/v1/auth/facebook').send({ accessToken: 'EAA'.padEnd(40, 'x') }).expect(400);
    expect(res.body.error.code).toBe('PROVIDER_NOT_CONFIGURED');
  });
});
