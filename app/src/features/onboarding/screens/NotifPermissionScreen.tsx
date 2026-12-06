import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { PetDrop } from '@/features/pet/components/PetDrop';
import {
  useRegisterPushTokenMutation,
  useUpdateRemindersMutation,
} from '@/features/reminders/hooks/useReminders';
import { usePetQuery } from '@/features/water-log/hooks/useWaterLog';
import { resolvePushPlatform } from '@/shared/lib/notifications';
import { useNotificationPort } from '@/shared/providers/AppProviders';
import { theme } from '@/shared/theme/tokens';
import { Button, Card } from '@/shared/ui';

export interface NotifPermissionScreenProps {
  onComplete: () => void;
}

const DEFAULT_REMINDER_PAYLOAD = {
  kind: 'fixed' as const,
  times: ['09:00', '11:30', '14:00', '16:30', '19:00'],
  interval_minutes: 120,
  interval_start: '09:00',
  interval_end: '20:00',
  quiet_start: '22:00',
  quiet_end: '08:00',
  max_per_day: 6,
};

function BellButtonIcon() {
  return (
    <Svg
      width={theme.sizes.iconMd}
      height={theme.sizes.iconMd}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.primaryForeground}
      strokeWidth={theme.sizes.borderWidthSelected}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" />
      <Path d="M10 21h4" />
    </Svg>
  );
}

/**
 * Screen 5 (Permitir avisos): faithful to NotifPermission.html (RF-40 to RF-43).
 */
export function NotifPermissionScreen({ onComplete }: NotifPermissionScreenProps) {
  const { t } = useTranslation();
  const notificationPort = useNotificationPort();
  const petQuery = usePetQuery();
  const updateReminders = useUpdateRemindersMutation();
  const registerPushToken = useRegisterPushTokenMutation();
  const [submitting, setSubmitting] = useState<'allow' | 'skip' | null>(null);

  const petName = petQuery.data?.name ?? 'Pingo';
  const petColor = petQuery.data?.color ?? 'blue';

  const handleAllow = async () => {
    if (submitting !== null) {
      return;
    }
    setSubmitting('allow');
    try {
      const result = await notificationPort.requestPermission();
      if (result.status === 'granted') {
        if (result.pushToken) {
          await registerPushToken
            .mutateAsync({
              token: result.pushToken,
              platform: resolvePushPlatform(),
            })
            .catch(() => undefined);
        }
        await updateReminders
          .mutateAsync({ ...DEFAULT_REMINDER_PAYLOAD, enabled: true })
          .catch(() => undefined);
      }
    } finally {
      setSubmitting(null);
      onComplete();
    }
  };

  const handleNotNow = async () => {
    if (submitting !== null) {
      return;
    }
    setSubmitting('skip');
    try {
      await updateReminders
        .mutateAsync({ ...DEFAULT_REMINDER_PAYLOAD, enabled: false })
        .catch(() => undefined);
    } finally {
      setSubmitting(null);
      onComplete();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.step}>{t('notifications.step')}</Text>

        <View style={styles.hero}>
          <PetDrop state="happy" color={petColor} name={petName} event="calm" />
          <Text accessibilityRole="header" style={styles.title}>
            {t('notifications.title', { name: petName })}
          </Text>
          <Text style={styles.subtitle}>{t('notifications.subtitle')}</Text>

          <Card radius="md" padding="lg" style={styles.exampleCard} testID="notif-example-card">
            <View style={styles.exampleIconWrap}>
              <PetDrop
                state="happy"
                color={petColor}
                name={petName}
                size={theme.sizes.chartRowIconBox}
                reduceMotion
              />
            </View>
            <View style={styles.exampleContent}>
              <View style={styles.exampleHeader}>
                <Text style={styles.exampleBrand}>{t('app.name')}</Text>
                <Text style={styles.exampleTime}>{t('notifications.exampleNow')}</Text>
              </View>
              <Text style={styles.exampleBody}>
                {t('notifications.exampleBody', { name: petName })}
              </Text>
            </View>
          </Card>

          <Text style={styles.exampleHint}>{t('notifications.exampleHint')}</Text>
        </View>

        <View style={styles.actions}>
          <Button
            label={t('notifications.allowButton')}
            variant="primary"
            leftIcon={<BellButtonIcon />}
            loading={submitting === 'allow'}
            disabled={submitting !== null}
            onPress={() => {
              void handleAllow();
            }}
            testID="notif-allow-button"
          />
          <Button
            label={t('notifications.notNowButton')}
            variant="secondary"
            loading={submitting === 'skip'}
            disabled={submitting !== null}
            onPress={() => {
              void handleNotNow();
            }}
            testID="notif-skip-button"
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.safeBottom,
    justifyContent: 'space-between',
    gap: theme.spacing.xxl,
  },
  step: {
    ...theme.typography.step,
    color: theme.colors.mutedForeground,
  },
  hero: {
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  title: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  exampleCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginTop: theme.spacing.sm,
  },
  exampleIconWrap: {
    width: theme.sizes.minTouchTarget,
    height: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.chartLogIcon,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exampleContent: {
    flex: 1,
    gap: theme.spacing.xxs,
  },
  exampleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  exampleBrand: {
    ...theme.typography.label,
    color: theme.colors.foreground,
  },
  exampleTime: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  exampleBody: {
    ...theme.typography.caption,
    color: theme.colors.foreground,
  },
  exampleHint: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  actions: {
    gap: theme.spacing.md,
  },
});
