import { Platform } from 'react-native';

export interface CustomPreset {
  id: string;
  label: string;
  volume_ml: number;
}

const STORAGE_KEY = 'pingo.custom_presets.v1';
const MAX_CUSTOM_PRESETS = 3;
const MIN_VOLUME_ML = 50;
const MAX_VOLUME_ML = 1500;

interface SimpleStorage {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
}

const memoryStore = new Map<string, string>();
let resolvedStorage: SimpleStorage | null = null;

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

export function getCustomPresets(): CustomPreset[] {
  const raw = getStorage().getString(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item): item is CustomPreset =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as CustomPreset).id === 'string' &&
          typeof (item as CustomPreset).label === 'string' &&
          typeof (item as CustomPreset).volume_ml === 'number',
      )
      .slice(0, MAX_CUSTOM_PRESETS);
  } catch {
    return [];
  }
}

export function addCustomPreset(label: string, volumeMl: number): CustomPreset[] {
  const cleanLabel = label.trim().slice(0, 20);
  const safeVolume = Math.max(MIN_VOLUME_ML, Math.min(MAX_VOLUME_ML, Math.round(volumeMl)));
  if (!cleanLabel) {
    return getCustomPresets();
  }
  const existing = getCustomPresets();
  const next: CustomPreset[] = [
    ...existing.slice(0, MAX_CUSTOM_PRESETS - 1),
    {
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel,
      volume_ml: safeVolume,
    },
  ];
  getStorage().set(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function removeCustomPreset(id: string): CustomPreset[] {
  const next = getCustomPresets().filter((item) => item.id !== id);
  getStorage().set(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function clearCustomPresetsForTests(): void {
  memoryStore.delete(STORAGE_KEY);
}
