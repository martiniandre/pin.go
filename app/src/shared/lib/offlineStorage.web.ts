const memoryStore = new Map<string, string>();

function getWebLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted web contexts.
  }
  return null;
}

/**
 * Lightweight web offline storage shim matching the MMKV interface without bundling react-native-mmkv.
 */
export const offlineStorage = {
  getString(key: string): string | undefined {
    const storage = getWebLocalStorage();
    if (storage) {
      const value = storage.getItem(key);
      return value === null ? undefined : value;
    }
    return memoryStore.get(key);
  },
  set(key: string, value: string): void {
    const storage = getWebLocalStorage();
    if (storage) {
      storage.setItem(key, value);
      return;
    }
    memoryStore.set(key, value);
  },
  remove(key: string): void {
    const storage = getWebLocalStorage();
    if (storage) {
      storage.removeItem(key);
      return;
    }
    memoryStore.delete(key);
  },
  clearAll(): void {
    const storage = getWebLocalStorage();
    if (storage) {
      storage.clear();
      return;
    }
    memoryStore.clear();
  },
};
