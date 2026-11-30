import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SignInScreen, TermsScreen } from '@/features/onboarding';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Button, NoticeBanner } from '@/shared/ui';

export default function IndexScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { status, hydrationError, retryHydration, signOut } = useAuth();

  if (status === 'authenticated') {
    return <Redirect href="/(tabs)/home" />;
  }

  if (status === 'needs_consent') {
    return (
      <TermsScreen
        onNavigateToHome={() => {
          router.replace('/(tabs)/home');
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
          router.replace('/(tabs)/home');
        }}
      />
    );
  }

  if (hydrationError) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.recoveryContent} testID="index-hydration-error">
          <Text accessibilityRole="header" style={styles.brandWordmark}>
            {t('app.brandPrefix')}
            <Text style={styles.brandSuffix}>{t('app.brandSuffix')}</Text>
          </Text>
          <NoticeBanner
            variant={isNetworkError(hydrationError) ? 'warning' : 'error'}
            title={t('auth.signIn.sessionRecoveryTitle')}
            message={t(mapErrorToTranslationKey(hydrationError))}
            actionLabel={t('common.retry')}
            onAction={() => {
              void retryHydration();
            }}
          />
          <Button
            label={t('auth.signIn.signOutFallback')}
            variant="secondary"
            fullWidth
            onPress={() => {
              void signOut();
            }}
            testID="index-recovery-signout"
          />
        </View>
      </SafeAreaView>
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
