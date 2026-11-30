import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/shared/theme/tokens';

export interface RouteLoadingViewProps {
  label: string;
  testID?: string;
}

/**
 * Accessible centered loading state shared across protected route guards.
 */
export function RouteLoadingView({ label, testID }: RouteLoadingViewProps) {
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
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.text}>{label}</Text>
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
  text: {
    ...theme.typography.bodyMedium,
    color: theme.colors.mutedForeground,
  },
});
