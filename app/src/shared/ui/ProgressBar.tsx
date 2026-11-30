import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { theme } from '@/shared/theme/tokens';

export type ProgressBarTrackVariant = 'primarySoft' | 'border';

export interface ProgressBarProps {
  value: number;
  max?: number;
  accessibilityLabel?: string;
  trackVariant?: ProgressBarTrackVariant;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Accessible horizontal progress bar rendered strictly with design-system tokens.
 */
export function ProgressBar({
  value,
  max = 100,
  accessibilityLabel,
  trackVariant = 'primarySoft',
  style,
  testID,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const clampedNow = Math.min(Math.max(value, 0), safeMax);
  const percentage = (clampedNow / safeMax) * 100;
  const trackColor = trackVariant === 'border' ? theme.colors.border : theme.colors.primarySoft;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: safeMax, now: clampedNow }}
      testID={testID}
      style={[styles.track, { backgroundColor: trackColor }, style]}
    >
      <View
        testID={testID ? `${testID}-fill` : undefined}
        style={[styles.fill, { width: `${percentage}%` }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: theme.sizes.progressBarHeight,
    borderRadius: theme.radii.progress,
    overflow: 'hidden',
    width: '100%',
  },
  fill: {
    height: '100%',
    borderRadius: theme.radii.progress,
    backgroundColor: theme.colors.primary,
  },
});
