import { describe, expect, it } from 'vitest';
import {
  ageOn,
  emailSchema,
  facebookSignInRequestSchema,
  isOldEnough,
  onboardingRequestSchema,
  signupRequestSchema,
  usernameSchema,
} from '../src';

const today = new Date(Date.UTC(2026, 10, 30)); // 2026-11-30

describe('ageOn / isOldEnough (FR-AUTH-5)', () => {
  it('counts whole years, including the birthday itself', () => {
    expect(ageOn('2013-11-30', today)).toBe(13);
    expect(ageOn('2013-12-01', today)).toBe(12);
    expect(ageOn('2000-02-29', today)).toBe(26);
  });
  it('requires 13 or older', () => {
    expect(isOldEnough('2013-11-30', today)).toBe(true);
    expect(isOldEnough('2013-12-01', today)).toBe(false);
  });
});

describe('emailSchema', () => {
  it('trims and lowercases', () => {
    expect(emailSchema.parse('  Maya@Example.COM ')).toBe('maya@example.com');
  });
  it('rejects malformed addresses', () => {
    expect(emailSchema.safeParse('maya@').success).toBe(false);
  });
});

describe('signupRequestSchema', () => {
  it('enforces the minimum password length and date format', () => {
    expect(signupRequestSchema.safeParse({ email: 'a@b.co', password: 'short', dateOfBirth: '2000-01-01' }).success).toBe(false);
    expect(signupRequestSchema.safeParse({ email: 'a@b.co', password: 'long enough pw', dateOfBirth: '01/01/2000' }).success).toBe(false);
    expect(signupRequestSchema.safeParse({ email: 'a@b.co', password: 'long enough pw', dateOfBirth: '2000-01-01' }).success).toBe(true);
  });
  it('rejects impossible dates', () => {
    expect(signupRequestSchema.safeParse({ email: 'a@b.co', password: 'long enough pw', dateOfBirth: '2000-13-40' }).success).toBe(false);
  });
});

describe('usernameSchema (FR-AUTH-6)', () => {
  it.each([
    ['maya_l', true],
    ['Maya', true],
    ['m', false],
    ['1maya', false],
    ['maya-l', false],
    ['a'.repeat(21), false],
  ])('%s → %s', (input, ok) => {
    expect(usernameSchema.safeParse(input).success).toBe(ok);
  });
  it('lowercases', () => {
    expect(onboardingRequestSchema.parse({ username: 'Maya_L', displayName: 'Maya' }).username).toBe('maya_l');
  });
});

describe('facebookSignInRequestSchema', () => {
  const t = 'x'.repeat(30);
  it('needs exactly one token type', () => {
    expect(facebookSignInRequestSchema.safeParse({ accessToken: t }).success).toBe(true);
    expect(facebookSignInRequestSchema.safeParse({ authenticationToken: t }).success).toBe(true);
    expect(facebookSignInRequestSchema.safeParse({}).success).toBe(false);
    expect(facebookSignInRequestSchema.safeParse({ accessToken: t, authenticationToken: t }).success).toBe(false);
  });
});
