import { useRouter } from 'expo-router';
import React from 'react';

import { ProfileScreen } from '@/features/settings';

export default function ProfileTabRoute() {
  const router = useRouter();

  return (
    <ProfileScreen
      onNavigateToDeleteAccount={() => {
        router.push('/delete-account');
      }}
      onSignedOut={() => {
        router.replace('/(auth)/sign-in');
      }}
    />
  );
}
