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

import { AppProviders } from '@/shared/providers/AppProviders';

export default function RootLayout() {
  useFonts({
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });

  return (
    <AppProviders>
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
    </AppProviders>
  );
}
