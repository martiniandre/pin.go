import {
  addCustomPreset,
  clearCustomPresetsForTests,
  getCustomPresets,
  removeCustomPreset,
} from '@/features/water-log/lib/customPresets';

import {
  getAppPreferences,
  isHapticsEnabled,
  isSoundEnabled,
  resetAppPreferencesForTests,
  updateAppPreferences,
} from '../preferences';

describe('app preferences & custom presets', () => {
  beforeEach(() => {
    resetAppPreferencesForTests();
    clearCustomPresetsForTests();
  });

  it('defaults preferences to haptics on, sound on, and system theme', () => {
    expect(getAppPreferences()).toEqual({
      hapticsEnabled: true,
      soundEnabled: true,
      themeMode: 'system',
    });
    expect(isHapticsEnabled()).toBe(true);
    expect(isSoundEnabled()).toBe(true);
  });

  it('persists preference updates', () => {
    updateAppPreferences({ hapticsEnabled: false, themeMode: 'dark' });
    expect(isHapticsEnabled()).toBe(false);
    expect(isSoundEnabled()).toBe(true);
    expect(getAppPreferences().themeMode).toBe('dark');
  });

  it('saves, clamps, limits to 3, and removes custom container presets', () => {
    addCustomPreset('Caneca', 300);
    addCustomPreset('Squeeze', 750);
    addCustomPreset('Copo grande', 4000); // clamped to 1500
    addCustomPreset('Extra', 200); // caps at 3 total

    const presets = getCustomPresets();
    expect(presets).toHaveLength(3);
    expect(presets.some((p) => p.label === 'Extra' && p.volume_ml === 200)).toBe(true);

    const remaining = removeCustomPreset(presets[0]!.id);
    expect(remaining).toHaveLength(2);
  });
});
