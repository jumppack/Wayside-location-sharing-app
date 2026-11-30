/**
 * Product constants. Each one cites the requirement or decision it comes from in docs/DESIGN.md.
 */

/** Q12 / FR-PIN-5: allowed alert radii, in meters. */
export const ALERT_RADIUS_STEPS_M = [100, 200, 500, 1000, 2000, 3000] as const;
export type AlertRadiusM = (typeof ALERT_RADIUS_STEPS_M)[number];
export const DEFAULT_ALERT_RADIUS_M: AlertRadiusM = 200;

/** Q6-B / FR-ALR-3: re-entering within this long after leaving does not alert again. */
export const REALERT_COOLDOWN_MS = 30 * 60 * 1000;

/** Q13 / FR-ALR-6 */
export const MAX_WATCHES_PER_USER = 500;

/** §8.3: how many regions each OS lets one app monitor (Android's 100, minus one for safety). */
export const REGION_LIMIT = { ios: 20, android: 99 } as const;

/** §8.3: bounds on the radius of the refresh fence. */
export const REFRESH_FENCE_MIN_M = 200;
export const REFRESH_FENCE_MAX_M = 50_000;
/**
 * The refresh fence is shrunk by max(this, MARGIN_RATIO × radius), so the
 * refresh runs *before* the user reaches the nearest unmonitored pin. iOS
 * reports a region exit only after the device is some distance past the
 * boundary and has stayed there a while, which was ~17 s late at 40 m/s in the
 * M0 spike (DESIGN.md §8.6 S10).
 */
export const REFRESH_FENCE_MARGIN_M = 300;
export const REFRESH_FENCE_MARGIN_RATIO = 0.1;

/** Identifier prefix for the refresh fence, so it is never confused with a pin. */
export const REFRESH_FENCE_ID = '__refresh__';

/** FR-PIN-2 / Q11 */
export const PIN_LIMITS = {
  textMax: 2000,
  photosMax: 5,
  gifsMax: 1,
  altTextMax: 250,
  hashtagsMax: 10,
  hashtagMaxLength: 30,
} as const;

/** FR-SOC-2 */
export const COMMENT_MAX = 500;

/** FR-ACC-1 */
export const BIO_MAX = 160;

/** FR-AUTH-5 */
export const MIN_AGE_YEARS = 13;

/** FR-PIN-8: built-in tags offered as suggestions. */
export const BUILT_IN_TAGS = [
  'food',
  'coffee',
  'viewpoint',
  'hike',
  'art',
  'history',
  'nightlife',
  'shopping',
  'event',
  'hidden_gem',
  'photo_spot',
  'pets',
] as const;

/** FR-SOC-1 / Q14 */
export const REACTION_TYPES = ['heart', 'thumbs', 'laugh', 'wow', 'fire'] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];
export const REACTION_EMOJI: Record<ReactionType, string> = {
  heart: '❤️',
  thumbs: '👍',
  laugh: '😂',
  wow: '😮',
  fire: '🔥',
};

/** FR-PIN-3 */
export const PIN_VISIBILITIES = ['public', 'followers', 'private'] as const;
export type PinVisibility = (typeof PIN_VISIBILITIES)[number];
