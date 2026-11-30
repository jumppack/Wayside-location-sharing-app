import * as SecureStore from 'expo-secure-store';

/**
 * The refresh token lives in the Keychain (iOS) or Keystore (Android), never
 * in AsyncStorage. The access token is kept in memory only (DESIGN.md §10.2).
 */
const KEY = 'wayside.refreshToken';

export const secureSession = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (token: string) =>
    SecureStore.setItemAsync(KEY, token, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
