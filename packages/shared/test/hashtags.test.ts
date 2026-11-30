import { describe, expect, it } from 'vitest';
import { alertRadiusSchema, hashtagsSchema, isBuiltInTag, normalizeHashtag } from '../src';

describe('normalizeHashtag', () => {
  it.each([
    ['#Coffee', 'coffee'],
    ['  ##Hidden Gem!! ', 'hiddengem'],
    ['photo_spot', 'photo_spot'],
    ['Café', 'caf'],
    ['!!!', null],
    ['x'.repeat(40), 'x'.repeat(30)],
  ])('%s → %s', (input, expected) => {
    expect(normalizeHashtag(input)).toBe(expected);
  });
});

describe('hashtagsSchema', () => {
  it('normalizes, de-duplicates and keeps at most 10', () => {
    const input = ['#Food', 'food', 'FOOD', ...Array.from({ length: 12 }, (_, i) => `t${i}`)];
    const out = hashtagsSchema.parse(input);
    expect(out[0]).toBe('food');
    expect(out).toHaveLength(10);
    expect(new Set(out).size).toBe(out.length);
  });
});

describe('alertRadiusSchema', () => {
  it('accepts only the fixed steps', () => {
    expect(alertRadiusSchema.safeParse(200).success).toBe(true);
    expect(alertRadiusSchema.safeParse(250).success).toBe(false);
    expect(alertRadiusSchema.safeParse(50).success).toBe(false);
  });
});

describe('isBuiltInTag', () => {
  it('recognizes built-in tags', () => {
    expect(isBuiltInTag('hidden_gem')).toBe(true);
    expect(isBuiltInTag('random')).toBe(false);
  });
});
