import { decideSocialAccount, type ExistingAccount } from './link-decision.js';
import type { SocialProfile } from './social.types.js';

const profile = (p: Partial<SocialProfile> = {}): SocialProfile => ({
  provider: 'google',
  providerUserId: 'g-1',
  email: 'maya@example.com',
  emailVerified: true,
  name: 'Maya',
  ...p,
});
const account = (a: Partial<ExistingAccount> = {}): ExistingAccount & { id: string } => ({
  id: 'u1',
  emailVerified: true,
  hasPassword: true,
  ...a,
});

describe('decideSocialAccount (FR-AUTH-4)', () => {
  it('signs in when the provider account is already linked', () => {
    const u = account();
    expect(decideSocialAccount(profile(), u, null)).toEqual({ action: 'sign-in', user: u });
  });

  it('links to an existing verified account with the same verified email', () => {
    const u = account();
    expect(decideSocialAccount(profile(), null, u)).toEqual({ action: 'link', user: u, takeOver: false });
  });

  it('takes over an account whose email was never verified (pre-hijacking protection)', () => {
    const u = account({ emailVerified: false });
    expect(decideSocialAccount(profile(), null, u)).toEqual({ action: 'link', user: u, takeOver: true });
  });

  it('never links on an unverified provider email; creates a new account without that email', () => {
    const u = account();
    expect(decideSocialAccount(profile({ provider: 'facebook', emailVerified: false }), null, u)).toEqual({
      action: 'create',
      email: null,
    });
  });

  it('creates an account keeping a verified, unused email', () => {
    expect(decideSocialAccount(profile(), null, null)).toEqual({ action: 'create', email: 'maya@example.com' });
  });

  it('creates an account with no email when the provider shared none', () => {
    expect(decideSocialAccount(profile({ email: null, emailVerified: false }), null, null)).toEqual({
      action: 'create',
      email: null,
    });
  });
});
