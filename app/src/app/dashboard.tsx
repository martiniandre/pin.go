import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { DashboardScreen } from '@/features/dashboard';
import { useAuth } from '@/shared/providers/AuthProvider';
import { RouteLoadingView } from '@/shared/ui';

export default function DashboardRoute() {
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
    return <RouteLoadingView testID="dashboard-route-loading" label={t('common.loading')} />;
  }

  return (
    <DashboardScreen
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)/history');
        }
      }}
      onRequirePremium={() => {
        router.push('/paywall');
      }}
    />
  );
}
