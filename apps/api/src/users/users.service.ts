import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { UserDto } from '@wayside/shared';
import { type Model, Types } from 'mongoose';
import { ApiException } from '../common/api-exception.js';
import { type SocialProvider, USER_MODEL, type User, type UserDocument } from './user.schema.js';

const isDuplicateKey = (e: unknown, field: string) =>
  typeof e === 'object' && e !== null && (e as { code?: number }).code === 11000 &&
  JSON.stringify((e as { keyPattern?: unknown }).keyPattern ?? {}).includes(field);

/** Plain input for a new user (sub-documents as plain objects). */
export type NewUser = Partial<Omit<User, 'providers'>> & {
  providers?: { provider: SocialProvider; providerUserId: string; linkedAt: Date }[];
};

@Injectable()
export class UsersService {
  constructor(@InjectModel(USER_MODEL) private readonly users: Model<User>) {}

  findById(id: string | Types.ObjectId) {
    return this.users.findById(id).exec();
  }

  findByEmail(email: string) {
    return this.users.findOne({ email }).exec();
  }

  findByProvider(provider: SocialProvider, providerUserId: string) {
    return this.users.findOne({ providers: { $elemMatch: { provider, providerUserId } } }).exec();
  }

  create(fields: NewUser) {
    return this.users.create(fields);
  }

  async isUsernameAvailable(username: string, exceptUserId?: string) {
    const existing = await this.users.findOne({ username }, { _id: 1 }).lean().exec();
    return !existing || existing._id.toString() === exceptUserId;
  }

  /** Sets the username and display name; maps the unique-index race to USERNAME_TAKEN. */
  async setProfile(user: UserDocument, username: string, displayName: string) {
    user.username = username;
    user.displayName = displayName;
    try {
      await user.save();
    } catch (e) {
      if (isDuplicateKey(e, 'username')) throw ApiException.conflict('USERNAME_TAKEN', 'That username is taken. Try another.');
      throw e;
    }
    return user;
  }

  deleteById(id: Types.ObjectId) {
    return this.users.deleteOne({ _id: id }).exec();
  }

  toDto(user: UserDocument): UserDto {
    return {
      id: user._id.toString(),
      email: user.email ?? null,
      emailVerified: !!user.emailVerifiedAt,
      username: user.username ?? null,
      displayName: user.displayName ?? null,
      providers: [
        ...(user.passwordHash ? (['password'] as const) : []),
        ...user.providers.map((p) => p.provider as SocialProvider),
      ],
      ageVerified: !!user.ageVerifiedAt,
      needsOnboarding: !user.username || !user.ageVerifiedAt,
      createdAt: (user as unknown as { createdAt: Date }).createdAt.toISOString(),
    };
  }
}

export { isDuplicateKey };
