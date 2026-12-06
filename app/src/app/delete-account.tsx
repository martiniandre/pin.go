import { useRouter } from 'expo-router';
import React from 'react';

import { DeleteAccountScreen } from '@/features/settings/screens/DeleteAccountScreen';
import { useAuth } from '@/shared/providers/AuthProvider';

export default function DeleteAccountRoute() {
  const router = useRouter();
  const { status } = useAuth();

  return (
    <DeleteAccountScreen
      onBack={() => {
        if (status === 'unauthenticated') {
          router.replace('/(auth)/sign-in');
          return;
        }
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)/profile');
        }
      }}
      onNavigateToSignIn={() => {
        router.replace('/(auth)/sign-in');
      }}
    />
  );
}
