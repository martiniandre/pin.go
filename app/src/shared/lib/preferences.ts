import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

export type ThemeModePreference = 'system' | 'light' | 'dark';

export interface AppPreferences {
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  themeMode: ThemeModePreference;
}

const STORAGE_KEY = 'pingo.app_preferences.v1';

const DEFAULT_PREFERENCES: AppPreferences = {
  hapticsEnabled: true,
  soundEnabled: true,
  themeMode: 'system',
};

interface SimpleStorage {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
}

const memoryStore = new Map<string, string>();
let resolvedStorage: SimpleStorage | null = null;
const listeners = new Set<() => void>();
let cachedPreferences: AppPreferences | null = null;

function getStorage(): SimpleStorage {
  if (resolvedStorage) {
    return resolvedStorage;
  }
  if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
    resolvedStorage = {
      getString: (key) => memoryStore.get(key),
      set: (key, value) => {
        memoryStore.set(key, value);
      },
    };
    return resolvedStorage;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV } = require('react-native-mmkv') as {
      createMMKV: (config: { id: string }) => SimpleStorage;
    };
    resolvedStorage = createMMKV({ id: 'pingo-preferences' });
    return resolvedStorage;
  } catch {
    resolvedStorage = {
      getString: (key) => memoryStore.get(key),
      set: (key, value) => {
        memoryStore.set(key, value);
      },
    };
    return resolvedStorage;
  }
}

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getAppPreferences(): AppPreferences {
  if (cachedPreferences) {
    return cachedPreferences;
  }
  const raw = getStorage().getString(STORAGE_KEY);
  if (!raw) {
    cachedPreferences = DEFAULT_PREFERENCES;
    return cachedPreferences;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    const themeMode: ThemeModePreference =
      parsed.themeMode === 'light' || parsed.themeMode === 'dark' || parsed.themeMode === 'system'
        ? parsed.themeMode
        : 'system';
    cachedPreferences = {
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      themeMode,
    };
    return cachedPreferences;
  } catch {
    cachedPreferences = DEFAULT_PREFERENCES;
    return cachedPreferences;
  }
}

export function updateAppPreferences(patch: Partial<AppPreferences>): AppPreferences {
  const next: AppPreferences = {
    ...getAppPreferences(),
    ...patch,
  };
  cachedPreferences = next;
  getStorage().set(STORAGE_KEY, JSON.stringify(next));

  if (patch.themeMode !== undefined && Platform.OS !== 'web' && process.env.NODE_ENV !== 'test') {
    try {
      Appearance.setColorScheme?.(patch.themeMode === 'system' ? 'unspecified' : patch.themeMode);
    } catch {
      // Ignore if Appearance.setColorScheme is unsupported on this runtime.
    }
  }

  emitChange();
  return next;
}

export function isHapticsEnabled(): boolean {
  return getAppPreferences().hapticsEnabled;
}

export function isSoundEnabled(): boolean {
  return getAppPreferences().soundEnabled;
}

export function useAppPreferences(): AppPreferences {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getAppPreferences,
    getAppPreferences,
  );
}

export function resetAppPreferencesForTests(): void {
  memoryStore.delete(STORAGE_KEY);
  cachedPreferences = null;
}
