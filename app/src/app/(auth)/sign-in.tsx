import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { SignInScreen } from '@/features/onboarding';
import { usePetQuery } from '@/features/water-log';
import { useAuth } from '@/shared/providers/AuthProvider';
import { RouteLoadingView } from '@/shared/ui';

export default function SignInRoute() {
  const { t } = useTranslation();
  const router = useRouter();
  const { status } = useAuth();
  const petQuery = usePetQuery({ enabled: status === 'authenticated' });

  if (status === 'loading') {
    return <RouteLoadingView testID="sign-in-loading" label={t('common.loading')} />;
  }

  if (status === 'needs_consent') {
    return <Redirect href="/(auth)/terms" />;
  }

  if (status === 'authenticated') {
    if (petQuery.isLoading && !petQuery.data) {
      return <RouteLoadingView testID="sign-in-loading" label={t('common.loading')} />;
    }

    if (petQuery.data) {
      return <Redirect href={petQuery.data.needs_setup ? '/(auth)/pet-name' : '/(tabs)/home'} />;
    }

    return <Redirect href="/" />;
  }

  return (
    <SignInScreen
      onNavigateToTerms={() => {
        router.replace('/(auth)/terms');
      }}
      onNavigateToHome={() => {
        router.replace('/');
      }}
    />
  );
}
