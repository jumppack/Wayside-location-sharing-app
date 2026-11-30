import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { ApiException } from '../common/api-exception.js';
import { type CodePurpose, EMAIL_CODE_MODEL, type EmailCode } from './auth.schemas.js';
import { newSixDigitCode, safeEqualHex, sha256 } from './crypto.util.js';

export const CODE_TTL_MS = 15 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;
export const CODE_RESEND_COOLDOWN_MS = 60_000;

/**
 * Short-lived 6-digit codes sent by email (FR-AUTH-1, FR-AUTH-7). Only a hash
 * is stored. A new code replaces the previous one, and a code is single-use.
 */
@Injectable()
export class CodesService {
  constructor(@InjectModel(EMAIL_CODE_MODEL) private readonly codes: Model<EmailCode>) {}

  /** Issues a new code, unless one was sent within the cooldown. Returns null in that case. */
  async issue(userId: Types.ObjectId, purpose: CodePurpose, now = new Date()): Promise<string | null> {
    const existing = await this.codes.findOne({ userId, purpose }).lean().exec();
    if (existing && now.getTime() - existing.createdAt.getTime() < CODE_RESEND_COOLDOWN_MS) return null;
    const code = newSixDigitCode();
    await this.codes.findOneAndReplace(
      { userId, purpose },
      { userId, purpose, codeHash: sha256(code), attempts: 0, expiresAt: new Date(now.getTime() + CODE_TTL_MS), createdAt: now },
      { upsert: true },
    ).exec();
    return code;
  }

  /** Checks a code and consumes it on success. Throws a specific error otherwise. */
  async consume(userId: Types.ObjectId, purpose: CodePurpose, code: string, now = new Date()): Promise<void> {
    // Count the attempt first, atomically, so parallel guesses can't exceed the limit.
    const doc = await this.codes
      .findOneAndUpdate({ userId, purpose }, { $inc: { attempts: 1 } }, { new: true })
      .lean()
      .exec();
    if (!doc) throw ApiException.badRequest('INVALID_CODE', "That code isn't right. Check the email or ask for a new one.");
    if (doc.expiresAt.getTime() <= now.getTime()) {
      throw ApiException.badRequest('CODE_EXPIRED', 'That code has expired. Ask for a new one.');
    }
    if (doc.attempts > CODE_MAX_ATTEMPTS) {
      throw ApiException.forbidden('TOO_MANY_ATTEMPTS', 'Too many wrong codes. Ask for a new one.');
    }
    if (!safeEqualHex(doc.codeHash, sha256(code))) {
      throw ApiException.badRequest('INVALID_CODE', "That code isn't right. Check the email or ask for a new one.");
    }
    await this.codes.deleteOne({ _id: doc._id }).exec();
  }

  deleteAllForUser(userId: Types.ObjectId) {
    return this.codes.deleteMany({ userId }).exec();
  }
}
