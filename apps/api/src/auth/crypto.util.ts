import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** SHA-256, hex. Used for refresh tokens and codes, which are high-entropy or short-lived and rate-limited. */
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** A 256-bit random refresh token, URL-safe. */
export const newRefreshToken = () => randomBytes(32).toString('base64url');

/** A uniformly random 6-digit code, including leading zeros. */
export const newSixDigitCode = () => randomInt(0, 1_000_000).toString().padStart(6, '0');

export const safeEqualHex = (a: string, b: string) => {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && timingSafeEqual(x, y);
};
