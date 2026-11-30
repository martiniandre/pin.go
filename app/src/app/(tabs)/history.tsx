import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from '@/shared/theme/tokens';
import { Card } from '@/shared/ui';

export default function HistoryTabScreen() {
  const { t } = useTranslation();

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.container}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {t('tabs.history')}
        </Text>
        <Card>
          <Text style={styles.body}>{t('tabs.placeholder.history')}</Text>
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
