import { useRouter } from 'expo-router';
import React from 'react';

import { HomeScreen } from '@/features/water-log/screens/HomeScreen';

export default function HomeTabRoute() {
  const router = useRouter();

  return (
    <HomeScreen
      onNavigateToLifeLost={() => {
        router.replace('/life-lost');
      }}
      onNavigateToFainted={() => {
        router.replace('/fainted');
      }}
      onNavigateToPause={() => {
        router.push('/pause');
      }}
    />
  );
}
