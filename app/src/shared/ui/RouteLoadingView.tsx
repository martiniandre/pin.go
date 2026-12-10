import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

export interface RouteLoadingViewProps {
  label: string;
  testID?: string;
}

function BrandedDropMark() {
  return (
    <Svg width={92} height={106} viewBox="0 0 200 230">
      <Ellipse cx="100" cy="214" rx="46" ry="9" fill="rgba(20, 32, 46, 0.1)" />
      <Path
        d="M100 18 C100 18, 168 96, 168 142 C168 180, 138 206, 100 206 C62 206, 32 180, 32 142 C32 96, 100 18, 100 18 Z"
        fill={theme.colors.petFill}
        stroke={theme.colors.petStroke}
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <Path
        d="M66 108 C58 122, 56 140, 62 156"
        fill="none"
        stroke="rgba(255,255,255,0.7)"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <Circle cx="76" cy="134" r="8" fill={theme.colors.petStroke} />
      <Circle cx="79" cy="131" r="2.8" fill="#FFFFFF" />
      <Circle cx="124" cy="134" r="8" fill={theme.colors.petStroke} />
      <Circle cx="127" cy="131" r="2.8" fill="#FFFFFF" />
      <Path
        d="M86 152 Q100 166 114 152"
        fill="none"
        stroke={theme.colors.petStroke}
        strokeWidth="5.5"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Branded, accessible centered loading screen shared across app launch and protected route guards.
 */
export function RouteLoadingView({ label, testID }: RouteLoadingViewProps) {
  const { t } = useTranslation();
  const [bobAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bobAnim, {
          toValue: -8,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(bobAnim, {
          toValue: 0,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [bobAnim]);

  return (
    <SafeAreaView style={styles.container}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityState={{ busy: true }}
        style={styles.content}
        testID={testID}
      >
        <Animated.View style={{ transform: [{ translateY: bobAnim }] }}>
          <BrandedDropMark />
        </Animated.View>
        <Text style={styles.brandWordmark}>
          {t('app.brandPrefix')}
          <Text style={styles.brandSuffix}>{t('app.brandSuffix')}</Text>
        </Text>
        <View style={styles.spinnerRow}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text style={styles.text}>{label}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.screenHorizontal,
    gap: theme.spacing.md,
  },
  brandWordmark: {
    ...theme.typography.brandTitle,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  brandSuffix: {
    color: theme.colors.primary,
  },
  spinnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  text: {
    ...theme.typography.bodyMedium,
    color: theme.colors.mutedForeground,
  },
});
