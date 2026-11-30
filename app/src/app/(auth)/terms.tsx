import { useRouter } from 'expo-router';
import React from 'react';

import { TermsScreen } from '@/features/onboarding';

export default function TermsRoute() {
  const router = useRouter();

  return (
    <TermsScreen
      onNavigateToHome={() => {
        router.replace('/(tabs)/home');
      }}
    />
  );
}
