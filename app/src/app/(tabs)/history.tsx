import { useRouter } from 'expo-router';
import React from 'react';

import { HistoryScreen } from '@/features/history';

export default function HistoryTabRoute() {
  const router = useRouter();

  return (
    <HistoryScreen
      onNavigateToHome={() => {
        router.navigate('/(tabs)/home');
      }}
      onNavigateToDashboard={() => {
        router.push('/dashboard');
      }}
      onNavigateToPaywall={() => {
        router.push('/paywall');
      }}
    />
  );
}
