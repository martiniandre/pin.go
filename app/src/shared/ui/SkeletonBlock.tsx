import React from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { theme } from '@/shared/theme/tokens';

export interface SkeletonBlockProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Static loading placeholder respecting reduce-motion preferences and design tokens.
 */
export function SkeletonBlock({
  width = '100%',
  height = theme.sizes.skeletonLineHeight,
  borderRadius = theme.radii.input,
  accessibilityLabel,
  style,
  testID,
}: SkeletonBlockProps) {
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[
        styles.base,
        {
          width,
          height,
          borderRadius,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: theme.colors.disabled,
  },
});
