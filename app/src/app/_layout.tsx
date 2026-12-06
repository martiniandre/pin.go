import '../../global.css';

import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/nunito';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppProviders } from '@/shared/providers/AppProviders';
import { theme } from '@/shared/theme/tokens';

export default function RootLayout() {
  useFonts({
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });

  const navigator = (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)/sign-in" />
        <Stack.Screen name="(auth)/terms" />
        <Stack.Screen name="(auth)/pet-name" />
        <Stack.Screen name="(auth)/goal" />
        <Stack.Screen name="(auth)/notifications" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="widget-guide" />
        <Stack.Screen name="quick-log" />
        <Stack.Screen name="life-lost" />
        <Stack.Screen name="fainted" />
        <Stack.Screen name="delete-account" />
        <Stack.Screen name="paywall" />
        <Stack.Screen name="premium-active" />
        <Stack.Screen name="dashboard" />
        <Stack.Screen name="pause" />
        <Stack.Screen name="cosmetics" />
      </Stack>
    </>
  );

  return (
    <AppProviders>
      {Platform.OS === 'web' ? (
        <View style={styles.webBackdrop}>
          <View style={styles.webFrame}>{navigator}</View>
        </View>
      ) : (
        navigator
      )}
    </AppProviders>
  );
}

const styles = StyleSheet.create({
  webBackdrop: {
    flex: 1,
    backgroundColor: theme.colors.secondaryHover,
    alignItems: 'center',
  },
  webFrame: {
    flex: 1,
    width: '100%',
    maxWidth: theme.sizes.webAppMaxWidth,
    backgroundColor: theme.colors.background,
    borderLeftWidth: theme.sizes.borderWidthThin,
    borderRightWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.borderSubtle,
    paddingTop: theme.spacing.sm,
    overflow: 'hidden',
  },
});
