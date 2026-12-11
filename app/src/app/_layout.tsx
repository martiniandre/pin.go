import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppProviders } from '@/shared/providers/AppProviders';
import { theme } from '@/shared/theme/tokens';
import { useAppFonts } from '@/shared/theme/useAppFonts';

if (Platform.OS !== 'web' && process.env.NODE_ENV !== 'test') {
  void SplashScreen.preventAutoHideAsync().catch(() => {
    // Ignore if splash screen was already hidden.
  });
}

export default function RootLayout() {
  const [fontsReady] = useAppFonts();

  useEffect(() => {
    if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
      return;
    }
    if (fontsReady) {
      void SplashScreen.hideAsync().catch(() => {});
      return;
    }
    const fallbackTimer = setTimeout(() => {
      void SplashScreen.hideAsync().catch(() => {});
    }, 1500);
    return () => {
      clearTimeout(fallbackTimer);
    };
  }, [fontsReady]);

  const navigator = (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
          animation: 'ios_from_right',
          animationDuration: 220,
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade', animationDuration: 180 }} />
        <Stack.Screen name="(auth)/sign-in" options={{ animation: 'fade', animationDuration: 180 }} />
        <Stack.Screen name="(auth)/email-login" />
        <Stack.Screen name="(auth)/email-signup" />
        <Stack.Screen name="(auth)/pet-name" />
        <Stack.Screen name="(auth)/goal" />
        <Stack.Screen name="(auth)/notifications" />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade', animationDuration: 180 }} />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="widget-guide" />
        <Stack.Screen
          name="quick-log"
          options={{ animation: 'slide_from_bottom', animationDuration: 240 }}
        />
        <Stack.Screen
          name="life-lost"
          options={{ animation: 'slide_from_bottom', animationDuration: 240 }}
        />
        <Stack.Screen
          name="fainted"
          options={{ animation: 'slide_from_bottom', animationDuration: 240 }}
        />
        <Stack.Screen name="delete-account" />
        <Stack.Screen
          name="paywall"
          options={{ animation: 'slide_from_bottom', animationDuration: 240 }}
        />
        <Stack.Screen
          name="premium-active"
          options={{ animation: 'fade', animationDuration: 200 }}
        />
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
