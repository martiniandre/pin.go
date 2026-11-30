import { Redirect, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SignInScreen, TermsScreen } from '@/features/onboarding';
import { usePetQuery } from '@/features/water-log';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Button, NoticeBanner } from '@/shared/ui';

interface IndexRecoveryViewProps {
  error: unknown;
  onRetry: () => void;
  onSignOut: () => void;
  testID: string;
  signOutTestID: string;
}

function IndexRecoveryView({
  error,
  onRetry,
  onSignOut,
  testID,
  signOutTestID,
}: IndexRecoveryViewProps) {
  const { t } = useTranslation();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.recoveryContent} testID={testID}>
        <Text accessibilityRole="header" style={styles.brandWordmark}>
          {t('app.brandPrefix')}
          <Text style={styles.brandSuffix}>{t('app.brandSuffix')}</Text>
        </Text>
        <NoticeBanner
          variant={isNetworkError(error) ? 'warning' : 'error'}
          title={t('auth.signIn.sessionRecoveryTitle')}
          message={t(mapErrorToTranslationKey(error))}
          actionLabel={t('common.retry')}
          onAction={onRetry}
        />
        <Button
          label={t('auth.signIn.signOutFallback')}
          variant="secondary"
          fullWidth
          onPress={onSignOut}
          testID={signOutTestID}
        />
      </View>
    </SafeAreaView>
  );
}

export default function IndexScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { status, hydrationError, retryHydration, signOut } = useAuth();
  const [routeToPetSetup, setRouteToPetSetup] = useState(false);
  const petQuery = usePetQuery({
    enabled: status === 'authenticated' && !routeToPetSetup,
  });

  if (status === 'authenticated') {
    if (routeToPetSetup) {
      return <Redirect href="/(auth)/pet-name" />;
    }

    if (petQuery.data) {
      return <Redirect href={petQuery.data.needs_setup ? '/(auth)/pet-name' : '/(tabs)/home'} />;
    }

    if (petQuery.isError) {
      return (
        <IndexRecoveryView
          error={petQuery.error}
          onRetry={() => {
            void petQuery.refetch();
          }}
          onSignOut={() => {
            void signOut();
          }}
          testID="index-pet-error"
          signOutTestID="index-pet-signout"
        />
      );
    }
  }

  if (status === 'needs_consent') {
    return (
      <TermsScreen
        onNavigateToNext={() => {
          setRouteToPetSetup(true);
          router.replace('/(auth)/pet-name');
        }}
      />
    );
  }

  if (status === 'unauthenticated') {
    return (
      <SignInScreen
        onNavigateToTerms={() => {
          router.replace('/(auth)/terms');
        }}
        onNavigateToHome={() => {
          // Status transitions to 'authenticated', letting IndexScreen inspect pet.needs_setup.
        }}
      />
    );
  }

  if (hydrationError) {
    return (
      <IndexRecoveryView
        error={hydrationError}
        onRetry={() => {
          void retryHydration();
        }}
        onSignOut={() => {
          void signOut();
        }}
        testID="index-hydration-error"
        signOutTestID="index-recovery-signout"
      />
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('common.loading')}
        accessibilityState={{ busy: true }}
        style={styles.loadingContent}
        testID="index-loading"
      >
        <Text style={styles.brandWordmark}>
          {t('app.brandPrefix')}
          <Text style={styles.brandSuffix}>{t('app.brandSuffix')}</Text>
        </Text>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>{t('common.loading')}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  loadingContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.screenHorizontal,
    gap: theme.spacing.md,
  },
  recoveryContent: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.screenHorizontal,
    gap: theme.spacing.lg,
  },
  brandWordmark: {
    ...theme.typography.brandTitle,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  brandSuffix: {
    color: theme.colors.primary,
  },
  loadingText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.mutedForeground,
  },
});
