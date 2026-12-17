import { Platform, Vibration } from 'react-native';

import { isHapticsEnabled } from './preferences';

function canVibrate(): boolean {
  return Platform.OS !== 'web' && process.env.NODE_ENV !== 'test' && isHapticsEnabled();
}

/**
 * Ultra-light tactile tick for UI selections such as tapping a chart bar.
 */
export function triggerSelectionHaptic(): void {
  if (!canVibrate()) {
    return;
  }
  try {
    Vibration.vibrate(8);
  } catch {
    // Ignore when device does not support vibration.
  }
}

/**
 * Crisp short haptic pulse for water log confirmation and quick actions.
 */
export function triggerLightHaptic(): void {
  if (!canVibrate()) {
    return;
  }
  try {
    Vibration.vibrate(14);
  } catch {
    // Ignore when device does not support vibration.
  }
}

/**
 * Double-pulse celebratory haptic for pet wake-up, life recovery, or streak celebration.
 */
export function triggerSuccessHaptic(): void {
  if (!canVibrate()) {
    return;
  }
  try {
    Vibration.vibrate([0, 18, 45, 22]);
  } catch {
    // Ignore when device does not support vibration.
  }
}
