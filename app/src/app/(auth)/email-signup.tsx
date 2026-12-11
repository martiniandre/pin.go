import { useRouter, type Href } from 'expo-router';
import React from 'react';

import { EmailAuthScreen } from '@/features/onboarding/screens/EmailAuthScreen';

export default function EmailSignupRoute() {
  const router = useRouter();

  return (
    <EmailAuthScreen
      mode="signup"
      onBack={() => router.back()}
      onSuccess={() => router.replace('/')}
      onSwitchMode={() => router.replace('/(auth)/email-login' as Href)}
    />
  );
}
