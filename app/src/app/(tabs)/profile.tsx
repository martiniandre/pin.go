import { useRouter } from 'expo-router';
import React from 'react';

import { ProfileScreen } from '@/features/settings';

export default function ProfileTabRoute() {
  const router = useRouter();

  return (
    <ProfileScreen
      onNavigateToReminders={() => {
        router.push('/reminders');
      }}
      onNavigateToWidgetGuide={() => {
        router.push('/widget-guide');
      }}
      onNavigateToPause={() => {
        router.push('/pause');
      }}
      onNavigateToCosmetics={() => {
        router.push('/cosmetics');
      }}
      onNavigateToPaywall={() => {
        router.push('/paywall');
      }}
      onNavigateToDeleteAccount={() => {
        router.push('/delete-account');
      }}
      onSignedOut={() => {
        router.replace('/(auth)/sign-in');
      }}
    />
  );
}
