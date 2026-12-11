import { useRouter, type Href } from 'expo-router';
import React from 'react';

import { EmailAuthScreen } from '@/features/onboarding/screens/EmailAuthScreen';

export default function EmailLoginRoute() {
  const router = useRouter();

  return (
    <EmailAuthScreen
      mode="login"
      onBack={() => router.back()}
      onSuccess={() => router.replace('/')}
      onSwitchMode={() => router.replace('/(auth)/email-signup' as Href)}
    />
  );
}
