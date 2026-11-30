import { z } from 'zod';
import {
  ALERT_RADIUS_STEPS_M,
  BUILT_IN_TAGS,
  PIN_LIMITS,
  PIN_VISIBILITIES,
} from '../constants';

export const latLngSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const alertRadiusSchema = z
  .number()
  .refine((v): v is (typeof ALERT_RADIUS_STEPS_M)[number] =>
    (ALERT_RADIUS_STEPS_M as readonly number[]).includes(v), {
    message: `radius must be one of ${ALERT_RADIUS_STEPS_M.join(', ')} meters`,
  });

export const pinVisibilitySchema = z.enum(PIN_VISIBILITIES);

/**
 * FR-PIN-8: lowercases a hashtag, removes a leading '#', and keeps only
 * [a-z0-9_]. Returns null if nothing usable is left.
 */
export function normalizeHashtag(raw: string): string | null {
  const tag = raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, PIN_LIMITS.hashtagMaxLength);
  return tag.length > 0 ? tag : null;
}

/** Cleans every hashtag, drops duplicates and blanks, and keeps at most the limit. */
export function normalizeHashtags(raw: readonly string[]): string[] {
  const out: string[] = [];
  for (const r of raw) {
    const t = normalizeHashtag(r);
    if (t && !out.includes(t)) out.push(t);
    if (out.length === PIN_LIMITS.hashtagsMax) break;
  }
  return out;
}

export const hashtagsSchema = z
  .array(z.string())
  .max(PIN_LIMITS.hashtagsMax * 2)
  .transform(normalizeHashtags);

export const isBuiltInTag = (t: string) => (BUILT_IN_TAGS as readonly string[]).includes(t);
