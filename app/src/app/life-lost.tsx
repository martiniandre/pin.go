import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { LifeLostScreen } from '@/features/pet';
import { useAuth } from '@/shared/providers/AuthProvider';
import { RouteLoadingView } from '@/shared/ui';

export default function LifeLostRoute() {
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
    return <RouteLoadingView testID="life-lost-route-loading" label={t('common.loading')} />;
  }

  return (
    <LifeLostScreen
      onNavigateToHome={() => {
        router.replace('/(tabs)/home');
      }}
      onNavigateToPause={() => {
        router.push('/pause');
      }}
    />
  );
}
