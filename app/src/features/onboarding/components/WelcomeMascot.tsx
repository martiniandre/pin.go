import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

export interface WelcomeMascotProps {
  accessibilityLabel: string;
  size?: number;
  testID?: string;
}

/**
 * Static welcoming droplet illustration faithful to Main.html and compliant with reduce-motion.
 */
export const WelcomeMascot = React.memo(function WelcomeMascot({
  accessibilityLabel,
  size = theme.sizes.mascotHeroSize,
  testID,
}: WelcomeMascotProps) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={styles.container}
    >
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Ellipse cx="100" cy="192" rx="52" ry="6" fill={theme.colors.petShadow} />
        <G>
          <Path
            d="M100 18 C88 42 42 92 42 128 A58 58 0 0 0 158 128 C158 92 112 42 100 18Z"
            fill={theme.colors.petFill}
            stroke={theme.colors.petStroke}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <Ellipse
            cx="70"
            cy="100"
            rx="8"
            ry="17"
            fill={theme.colors.surface}
            opacity={0.55}
            transform="rotate(24 70 100)"
          />
          <Path
            d="M74 122 q9 -11 18 0 M108 122 q9 -11 18 0"
            stroke={theme.colors.petStroke}
            strokeWidth={5}
            fill="none"
            strokeLinecap="round"
          />
          <Path d="M86 138 Q100 158 114 138 Z" fill={theme.colors.petStroke} />
          <Path d="M93 146 q7 6 14 0" fill={theme.colors.petTongue} />
          <Circle cx="66" cy="138" r="7" fill={theme.colors.petCheek} />
          <Circle cx="134" cy="138" r="7" fill={theme.colors.petCheek} />
        </G>
        <Path
          transform="translate(34 70) scale(1)"
          d="M0 -12 L3 -3 L12 0 L3 3 L0 12 L-3 3 L-12 0 L-3 -3Z"
          fill={theme.colors.petSparkle}
        />
        <Path
          transform="translate(166 84) scale(0.8)"
          d="M0 -12 L3 -3 L12 0 L3 3 L0 12 L-3 3 L-12 0 L-3 -3Z"
          fill={theme.colors.petSparkle}
        />
        <Path
          transform="translate(150 44) scale(0.6)"
          d="M0 -12 L3 -3 L12 0 L3 3 L0 12 L-3 3 L-12 0 L-3 -3Z"
          fill={theme.colors.petSparkle}
        />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
