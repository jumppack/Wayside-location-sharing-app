import type { SocialProfile } from './social.types.js';

/** The parts of an existing user the decision depends on. */
export interface ExistingAccount {
  emailVerified: boolean;
  hasPassword: boolean;
}

export type LinkDecision<U> =
  | { action: 'sign-in'; user: U }
  | { action: 'link'; user: U; takeOver: boolean }
  | { action: 'create'; email: string | null };

/**
 * What a social sign-in should do (FR-AUTH-4):
 *
 * 1. This provider account is already linked → sign in.
 * 2. The provider **verified** an email that belongs to an existing account
 *    → link to it. If that account never verified its email, whoever created
 *    it didn't prove they own the address (a "pre-hijacking" attempt), so the
 *    provider wins: the account is taken over, its password is removed and
 *    its sessions are revoked.
 * 3. Otherwise → create a new account. The email is kept only if verified and
 *    not already used.
 */
export function decideSocialAccount<U extends ExistingAccount>(
  profile: SocialProfile,
  byProvider: U | null,
  byEmail: U | null,
): LinkDecision<U> {
  if (byProvider) return { action: 'sign-in', user: byProvider };
  if (profile.emailVerified && profile.email && byEmail) {
    return { action: 'link', user: byEmail, takeOver: !byEmail.emailVerified };
  }
  const email = profile.emailVerified && profile.email && !byEmail ? profile.email : null;
  return { action: 'create', email };
}
