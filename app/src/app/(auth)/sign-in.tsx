import { useRouter } from 'expo-router';
import React from 'react';

import { SignInScreen } from '@/features/onboarding';

export default function SignInRoute() {
  const router = useRouter();

  return (
    <SignInScreen
      onNavigateToTerms={() => {
        router.replace('/(auth)/terms');
      }}
      onNavigateToHome={() => {
        router.replace('/(tabs)/home');
      }}
    />
  );
}
