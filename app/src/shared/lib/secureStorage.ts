import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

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

const webMemoryStore = new Map<string, string>();

function getWebSessionStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore storage access errors in restricted web contexts.
  }
  return null;
}

export function hasStoredWebTokensSync(): boolean {
  if (Platform.OS !== 'web') {
    return false;
  }
  const storage = getWebSessionStorage();
  if (storage) {
    return Boolean(
      storage.getItem(SECURE_STORAGE_KEYS.accessToken) ||
        storage.getItem(SECURE_STORAGE_KEYS.refreshToken),
    );
  }
  return Boolean(
    webMemoryStore.get(SECURE_STORAGE_KEYS.accessToken) ||
      webMemoryStore.get(SECURE_STORAGE_KEYS.refreshToken),
  );
}

export const secureTokenStorage: SecureTokenStorage = {
  getItem: async (key) => {
    if (Platform.OS === 'web') {
      const storage = getWebSessionStorage();
      if (storage) {
        return storage.getItem(key);
      }
      return webMemoryStore.get(key) ?? null;
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: async (key, value) => {
    if (Platform.OS === 'web') {
      const storage = getWebSessionStorage();
      if (storage) {
        storage.setItem(key, value);
        return;
      }
      webMemoryStore.set(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  deleteItem: async (key) => {
    if (Platform.OS === 'web') {
      const storage = getWebSessionStorage();
      if (storage) {
        storage.removeItem(key);
        return;
      }
      webMemoryStore.delete(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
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
