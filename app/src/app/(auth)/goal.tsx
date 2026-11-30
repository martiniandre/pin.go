import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { GoalScreen } from '@/features/onboarding';
import { useAuth } from '@/shared/providers/AuthProvider';
import { RouteLoadingView } from '@/shared/ui';

export default function GoalRoute() {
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
    return <RouteLoadingView testID="goal-loading" label={t('common.loading')} />;
  }

  return (
    <GoalScreen
      onNavigateToHome={() => {
        router.replace('/(auth)/notifications');
      }}
    />
  );
}
