import { Schema, Types, type InferSchemaType } from 'mongoose';

/**
 * DESIGN.md §9.1 `sessions`: one document per refresh token. Rotating a token
 * revokes it and creates the next one in the same family. Presenting a
 * revoked token again means it was stolen or replayed, so the whole family is
 * revoked (NFR-4).
 */
export const sessionSchema = new Schema(
  {
    userId: { type: Types.ObjectId, required: true, index: true },
    familyId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    deviceLabel: { type: String, default: null },
    lastUsedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'sessions' },
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export type Session = InferSchemaType<typeof sessionSchema>;
export const SESSION_MODEL = 'Session';

/** DESIGN.md §9.1 `emailCodes`: hashed 6-digit codes for email verification and password reset. */
export const CODE_PURPOSES = ['verify', 'reset'] as const;
export type CodePurpose = (typeof CODE_PURPOSES)[number];

export const emailCodeSchema = new Schema(
  {
    userId: { type: Types.ObjectId, required: true },
    purpose: { type: String, enum: CODE_PURPOSES, required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'emailCodes' },
);
emailCodeSchema.index({ userId: 1, purpose: 1 }, { unique: true });
emailCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export type EmailCode = InferSchemaType<typeof emailCodeSchema> & { createdAt: Date };
export const EMAIL_CODE_MODEL = 'EmailCode';
