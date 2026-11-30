/**
 * App configuration from EXPO_PUBLIC_* variables (set them in apps/mobile/.env).
 * The iOS Simulator reaches the Mac at localhost. The Android emulator does
 * too after `adb reverse tcp:3000 tcp:3000` (DESIGN.md §12.3).
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/v1').replace(/\/$/, '');

/**
 * Social sign-in is switched on per provider once its client IDs exist
 * (docs/social-sign-in-setup.md). Until then the buttons explain why they're
 * unavailable.
 */
export const SOCIAL = {
  google: !!process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID && !!process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  facebook: !!process.env.EXPO_PUBLIC_FACEBOOK_APP_ID,
} as const;
