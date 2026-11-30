import * as SecureStore from 'expo-secure-store';

export const SECURE_STORAGE_KEYS = {
  accessToken: 'pingo.auth.access_token',
  refreshToken: 'pingo.auth.refresh_token',
} as const;

export interface SecureTokenStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export interface StoredTokenPair {
  accessToken: string | null;
  refreshToken: string | null;
}

export interface SessionTokenStore {
  getTokens(): Promise<StoredTokenPair>;
  setTokens(tokens: { accessToken: string; refreshToken: string }): Promise<void>;
  clearTokens(): Promise<void>;
}

export const secureTokenStorage: SecureTokenStorage = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItem: (key) => SecureStore.deleteItemAsync(key),
};

/**
 * Persists session access and refresh tokens exclusively in SecureStore (Keychain / Keystore).
 */
export function createSecureSessionTokenStore(
  storage: SecureTokenStorage = secureTokenStorage,
): SessionTokenStore {
  return {
    async getTokens() {
      const [accessToken, refreshToken] = await Promise.all([
        storage.getItem(SECURE_STORAGE_KEYS.accessToken),
        storage.getItem(SECURE_STORAGE_KEYS.refreshToken),
      ]);
      return { accessToken, refreshToken };
    },
    async setTokens({ accessToken, refreshToken }) {
      await Promise.all([
        storage.setItem(SECURE_STORAGE_KEYS.accessToken, accessToken),
        storage.setItem(SECURE_STORAGE_KEYS.refreshToken, refreshToken),
      ]);
    },
    async clearTokens() {
      await Promise.all([
        storage.deleteItem(SECURE_STORAGE_KEYS.accessToken),
        storage.deleteItem(SECURE_STORAGE_KEYS.refreshToken),
      ]);
    },
  };
}
