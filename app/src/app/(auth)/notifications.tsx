import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { NotifPermissionScreen } from '@/features/onboarding';
import { useAuth } from '@/shared/providers/AuthProvider';
import { RouteLoadingView } from '@/shared/ui';

export default function NotificationsOnboardingRoute() {
  const { t } = useTranslation();
  const router = useRouter();
  const { status } = useAuth();

  if (status === 'unauthenticated') {
    return <Redirect href="/(auth)/sign-in" />;
  }

  if (status === 'needs_consent') {
    return <Redirect href="/(auth)/terms" />;
  }

  if (status === 'loading') {
    return <RouteLoadingView testID="notifications-loading" label={t('common.loading')} />;
  }

  return (
    <NotifPermissionScreen
      onComplete={() => {
        router.replace('/(tabs)/home');
      }}
    />
  );
}
