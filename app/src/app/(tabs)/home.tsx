import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Card, NoticeBanner } from '@/shared/ui';

export default function HomeTabScreen() {
  const { t } = useTranslation();
  const { reactivationCanceled, dismissReactivationNotice } = useAuth();

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.container}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('tabs.home')}
        </Text>
        {reactivationCanceled ? (
          <NoticeBanner
            variant="info"
            title={t('auth.reactivation.title')}
            message={t('auth.reactivation.message')}
            dismissLabel={t('common.understood')}
            onDismiss={dismissReactivationNotice}
            testID="home-reactivation-banner"
          />
        ) : null}
        <Card>
          <Text style={styles.body}>{t('tabs.placeholder.home')}</Text>
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  title: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
  },
  body: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
  },
});
