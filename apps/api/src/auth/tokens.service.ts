import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { AuthTokens } from '@wayside/shared';
import { jwtVerify, SignJWT } from 'jose';
import { type Model, Types } from 'mongoose';
import { ApiException } from '../common/api-exception.js';
import type { Env } from '../config/env.js';
import { SESSION_MODEL, type Session } from './auth.schemas.js';
import { newRefreshToken, sha256 } from './crypto.util.js';

const ISSUER = 'wayside-api';
const AUDIENCE = 'wayside-app';

export interface AccessClaims {
  userId: string;
  /** Session family: one per sign-in on one device. */
  sessionId: string;
}

/**
 * Access tokens are short-lived HS256 JWTs. Refresh tokens are opaque random
 * strings stored only as hashes, rotated on every use, with reuse detection
 * (DESIGN.md §10.2, NFR-4).
 */
@Injectable()
export class TokensService {
  private readonly key: Uint8Array;
  private readonly accessTtlSec: number;
  private readonly refreshTtlMs: number;

  constructor(
    config: ConfigService<Env, true>,
    @InjectModel(SESSION_MODEL) private readonly sessions: Model<Session>,
  ) {
    this.key = new TextEncoder().encode(config.get('JWT_SECRET', { infer: true }));
    this.accessTtlSec = config.get('ACCESS_TOKEN_TTL_SEC', { infer: true });
    this.refreshTtlMs = config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) * 86_400_000;
  }

  /** Starts a new session family (a fresh sign-in). */
  issue(userId: Types.ObjectId, deviceLabel?: string): Promise<AuthTokens> {
    return this.createInFamily(userId, randomUUID(), deviceLabel ?? null);
  }

  /** Exchanges a refresh token for a new pair. The old one stops working. */
  async rotate(refreshToken: string, now = new Date()): Promise<AuthTokens & { userId: Types.ObjectId }> {
    const tokenHash = sha256(refreshToken);
    const current = await this.sessions
      .findOneAndUpdate(
        { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
        { $set: { revokedAt: now, lastUsedAt: now } },
        { new: false },
      )
      .lean()
      .exec();

    if (!current) {
      const known = await this.sessions.findOne({ tokenHash }).lean().exec();
      if (known?.revokedAt) {
        // A token that was already rotated or signed out is being used again.
        await this.revokeFamily(known.familyId, now);
        throw ApiException.unauthorized('REFRESH_TOKEN_REUSED', 'Your session ended for your security. Sign in again.');
      }
      throw ApiException.unauthorized('INVALID_REFRESH_TOKEN', 'Your session has expired. Sign in again.');
    }

    const next = await this.createInFamily(current.userId, current.familyId, current.deviceLabel ?? null);
    return { ...next, userId: current.userId };
  }

  /** Signs out one device: revokes the whole family the token belongs to. */
  async revoke(refreshToken: string, now = new Date()) {
    const session = await this.sessions.findOne({ tokenHash: sha256(refreshToken) }).lean().exec();
    if (session) await this.revokeFamily(session.familyId, now);
  }

  /** Signs out every device (password reset, account takeover protection). */
  revokeAllForUser(userId: Types.ObjectId, now = new Date()) {
    return this.sessions.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: now } }).exec();
  }

  deleteAllForUser(userId: Types.ObjectId) {
    return this.sessions.deleteMany({ userId }).exec();
  }

  async verifyAccess(token: string): Promise<AccessClaims> {
    try {
      const { payload } = await jwtVerify(token, this.key, { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] });
      if (payload.typ !== 'access' || typeof payload.sub !== 'string' || typeof payload.sid !== 'string') {
        throw new Error('wrong token type');
      }
      return { userId: payload.sub, sessionId: payload.sid };
    } catch {
      throw ApiException.unauthorized('UNAUTHORIZED', 'Sign in to continue.');
    }
  }

  private async createInFamily(userId: Types.ObjectId, familyId: string, deviceLabel: string | null): Promise<AuthTokens> {
    const refreshToken = newRefreshToken();
    await this.sessions.create({
      userId,
      familyId,
      tokenHash: sha256(refreshToken),
      deviceLabel,
      expiresAt: new Date(Date.now() + this.refreshTtlMs),
    });
    const accessToken = await new SignJWT({ typ: 'access', sid: familyId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId.toString())
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.accessTtlSec}s`)
      .sign(this.key);
    return { accessToken, expiresIn: this.accessTtlSec, refreshToken };
  }

  private revokeFamily(familyId: string, now: Date) {
    return this.sessions.updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: now } }).exec();
  }
}
