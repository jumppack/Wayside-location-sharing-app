import { Schema, type InferSchemaType, type HydratedDocument } from 'mongoose';

/** DESIGN.md §9.1 `users`. Only the fields M1 needs; later milestones add settings and counts. */
export const PROVIDERS = ['google', 'facebook'] as const;
export type SocialProvider = (typeof PROVIDERS)[number];

const linkedProviderSchema = new Schema(
  {
    provider: { type: String, enum: PROVIDERS, required: true },
    providerUserId: { type: String, required: true },
    linkedAt: { type: Date, required: true },
  },
  { _id: false },
);

export const userSchema = new Schema(
  {
    username: { type: String, default: null },
    displayName: { type: String, default: null },
    email: { type: String, default: null },
    emailVerifiedAt: { type: Date, default: null },
    passwordHash: { type: String, default: null },
    providers: { type: [linkedProviderSchema], default: [] },
    /** When the user passed the 13+ check. The date of birth itself is never stored (FR-AUTH-5). */
    ageVerifiedAt: { type: Date, default: null },
    status: { type: String, enum: ['active', 'deleting'], default: 'active' },
  },
  { timestamps: true, collection: 'users' },
);

// Unique only when set: many users can have no username (before onboarding) or no email (social-only).
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
userSchema.index({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } });
userSchema.index(
  { 'providers.provider': 1, 'providers.providerUserId': 1 },
  { unique: true, partialFilterExpression: { 'providers.providerUserId': { $exists: true } } },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<User>;
export const USER_MODEL = 'User';
