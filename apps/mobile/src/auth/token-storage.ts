import * as SecureStore from 'expo-secure-store';

const KEY = 'jop.refreshToken';

/**
 * The refresh token lives in the phone's secure storage (Keychain on iOS,
 * Keystore on Android). Passwords are never stored on the phone at all.
 * If storage fails, the person simply has to log in again next time.
 */
export async function readRefreshToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function saveRefreshToken(token: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, token);
  } catch {
    // Not fatal: the session works now and will need a new login next launch.
  }
}

export async function clearRefreshToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Nothing to clear.
  }
}
