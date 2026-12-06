import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import type { ReminderSettingsResponse, ReminderSettingsUpdateRequest } from '@/shared/api/types';
import type { NotificationPermissionStatus } from '@/shared/lib/notifications';
import { useNotificationPort } from '@/shared/providers/AppProviders';
import { theme } from '@/shared/theme/tokens';
import {
  AppModal,
  Button,
  Card,
  Chip,
  IconButton,
  NoticeBanner,
  ScreenHeader,
  SkeletonBlock,
} from '@/shared/ui';

import { useRemindersQuery, useUpdateRemindersMutation } from '../hooks/useReminders';

export interface RemindersScreenProps {
  onBack?: () => void;
  onNavigateToPaywall?: () => void;
}

const CANDIDATE_TIMES = [
  '08:00',
  '09:00',
  '10:00',
  '11:30',
  '12:30',
  '14:00',
  '15:30',
  '16:30',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
] as const;

const INTERVAL_OPTIONS_MINUTES = [60, 120, 180] as const;

const QUIET_PRESETS: readonly { start: string; end: string }[] = [
  { start: '21:00', end: '07:00' },
  { start: '22:00', end: '08:00' },
  { start: '23:00', end: '07:00' },
  { start: '23:00', end: '08:00' },
];

function CloseIcon() {
  return (
    <Svg
      width={theme.sizes.iconMd}
      height={theme.sizes.iconMd}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.foreground}
      strokeWidth={theme.sizes.borderWidthSelected}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  );
}

function PlusIcon() {
  return (
    <Svg
      width={theme.sizes.iconMd}
      height={theme.sizes.iconMd}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.primary}
      strokeWidth={theme.sizes.iconCheckStroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

function MinusIcon() {
  return (
    <Svg
      width={theme.sizes.iconMd}
      height={theme.sizes.iconMd}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.foreground}
      strokeWidth={theme.sizes.borderWidthSelected}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M5 12h14" />
    </Svg>
  );
}

function CheckIcon() {
  return (
    <Svg
      width={theme.sizes.iconSm}
      height={theme.sizes.iconSm}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.primary}
      strokeWidth={theme.sizes.iconCheckStroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M5 12l5 5 9-10" />
    </Svg>
  );
}

function SunIcon() {
  return (
    <Svg
      width={theme.sizes.iconLog}
      height={theme.sizes.iconLog}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.premiumForeground}
      strokeWidth={theme.sizes.borderWidthSelected}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Circle cx={12} cy={12} r={4} />
      <Path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" />
    </Svg>
  );
}

function toPayload(settings: ReminderSettingsResponse): ReminderSettingsUpdateRequest {
  return {
    enabled: settings.enabled,
    kind: settings.kind,
    times: settings.times,
    interval_minutes: settings.interval_minutes,
    interval_start: settings.interval_start,
    interval_end: settings.interval_end,
    quiet_start: settings.quiet_start,
    quiet_end: settings.quiet_end,
    max_per_day: settings.max_per_day,
  };
}

/**
 * Screen 15 (Lembretes): faithful to Reminders.html (RF-40 to RF-43).
 */
export function RemindersScreen({ onBack, onNavigateToPaywall }: RemindersScreenProps) {
  const { t } = useTranslation();
  const notificationPort = useNotificationPort();
  const remindersQuery = useRemindersQuery();
  const updateMutation = useUpdateRemindersMutation();

  const [permissionStatus, setPermissionStatus] =
    useState<NotificationPermissionStatus>('undetermined');
  const [addTimeModalVisible, setAddTimeModalVisible] = useState(false);
  const [quietModalVisible, setQuietModalVisible] = useState(false);
  const [smartNoticeVisible, setSmartNoticeVisible] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: 'info' | 'warning' | 'error' | 'success';
    message: string;
    retryPayload?: ReminderSettingsUpdateRequest;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void notificationPort.getStatus().then((status) => {
      if (active) {
        setPermissionStatus(status);
      }
    });
    return () => {
      active = false;
    };
  }, [notificationPort]);

  const submitUpdate = async (nextPayload: ReminderSettingsUpdateRequest) => {
    setFeedback(null);
    try {
      await updateMutation.mutateAsync(nextPayload);
      setFeedback({
        variant: 'success',
        message: t('reminders.savedNotice'),
      });
    } catch (error) {
      setFeedback({
        variant: isNetworkError(error) ? 'warning' : 'error',
        message: t(mapErrorToTranslationKey(error)),
        retryPayload: nextPayload,
      });
    }
  };

  if (remindersQuery.isLoading && !remindersQuery.data) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title={t('reminders.title')} onBack={onBack} backLabel={t('common.back')} />
        <View style={styles.content} testID="reminders-loading">
          <SkeletonBlock
            height={theme.sizes.skeletonCardHeight}
            borderRadius={theme.radii.cardSm}
            accessibilityLabel={t('common.loading')}
          />
          <SkeletonBlock
            height={theme.sizes.skeletonCardHeight}
            borderRadius={theme.radii.cardSm}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (remindersQuery.isError && !remindersQuery.data) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title={t('reminders.title')} onBack={onBack} backLabel={t('common.back')} />
        <View style={styles.content}>
          <NoticeBanner
            variant={isNetworkError(remindersQuery.error) ? 'warning' : 'error'}
            message={t(mapErrorToTranslationKey(remindersQuery.error))}
            actionLabel={t('common.retry')}
            onAction={() => {
              void remindersQuery.refetch();
            }}
            testID="reminders-load-error"
          />
        </View>
      </SafeAreaView>
    );
  }

  const settings = remindersQuery.data;
  if (!settings) {
    return null;
  }

  const maxAllowed = settings.max_allowed_per_day;
  const availableCandidateTimes = CANDIDATE_TIMES.filter(
    (slot) => !settings.times.includes(slot),
  );
  const canAddMoreTimes = settings.times.length < maxAllowed && availableCandidateTimes.length > 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader title={t('reminders.title')} onBack={onBack} backLabel={t('common.back')} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {permissionStatus === 'denied' ? (
          <NoticeBanner
            variant="warning"
            title={t('reminders.deniedTitle')}
            message={t('reminders.deniedBody')}
            actionLabel={t('reminders.openSettings')}
            onAction={() => {
              void notificationPort.openSystemSettings();
            }}
            testID="reminders-denied-banner"
          />
        ) : null}

        {feedback ? (
          <NoticeBanner
            variant={feedback.variant}
            message={feedback.message}
            actionLabel={feedback.retryPayload ? t('common.retry') : undefined}
            onAction={
              feedback.retryPayload
                ? () => {
                    if (feedback.retryPayload) {
                      void submitUpdate(feedback.retryPayload);
                    }
                  }
                : undefined
            }
            dismissLabel={!feedback.retryPayload ? t('common.understood') : undefined}
            onDismiss={!feedback.retryPayload ? () => setFeedback(null) : undefined}
            testID="reminders-feedback-banner"
          />
        ) : null}

        <Card radius="sm" padding="lg" style={styles.switchCard}>
          <Text style={styles.switchLabel}>{t('reminders.enabledLabel')}</Text>
          <Switch
            value={settings.enabled}
            onValueChange={(nextEnabled) => {
              void submitUpdate({ ...toPayload(settings), enabled: nextEnabled });
            }}
            disabled={updateMutation.isPending}
            accessibilityLabel={t('reminders.enabledLabel')}
            accessibilityRole={Platform.OS === 'web' ? undefined : 'switch'}
            trackColor={{
              false: theme.colors.disabled,
              true: theme.colors.primary,
            }}
            thumbColor={theme.colors.surface}
            testID="reminders-enabled-switch"
          />
        </Card>

        <View
          accessibilityRole="tablist"
          accessibilityLabel={t('reminders.kindTabListLabel')}
          style={styles.segmentTrack}
        >
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: settings.kind === 'fixed' }}
            onPress={() => {
              if (settings.kind !== 'fixed') {
                void submitUpdate({ ...toPayload(settings), kind: 'fixed' });
              }
            }}
            style={[
              styles.segmentTab,
              settings.kind === 'fixed' ? styles.segmentTabSelected : undefined,
            ]}
            testID="reminders-tab-fixed"
          >
            {settings.kind === 'fixed' ? <CheckIcon /> : null}
            <Text
              style={[
                styles.segmentLabel,
                settings.kind === 'fixed' ? styles.segmentLabelSelected : undefined,
              ]}
            >
              {t('reminders.kindFixed')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: settings.kind === 'interval' }}
            onPress={() => {
              if (settings.kind !== 'interval') {
                void submitUpdate({ ...toPayload(settings), kind: 'interval' });
              }
            }}
            style={[
              styles.segmentTab,
              settings.kind === 'interval' ? styles.segmentTabSelected : undefined,
            ]}
            testID="reminders-tab-interval"
          >
            {settings.kind === 'interval' ? <CheckIcon /> : null}
            <Text
              style={[
                styles.segmentLabel,
                settings.kind === 'interval' ? styles.segmentLabelSelected : undefined,
              ]}
            >
              {t('reminders.kindInterval')}
            </Text>
          </Pressable>
        </View>

        {settings.kind === 'fixed' ? (
          <Card radius="sm" padding="none" testID="reminders-fixed-card">
            {settings.times.map((slot, index) => (
              <View
                key={slot}
                style={[styles.timeRow, index > 0 ? styles.rowDivider : undefined]}
              >
                <Text style={styles.timeText}>{slot}</Text>
                <IconButton
                  accessibilityLabel={t('reminders.removeTimeLabel', { time: slot })}
                  variant="ghost"
                  disabled={updateMutation.isPending || (settings.enabled && settings.times.length <= 1)}
                  onPress={() => {
                    const nextTimes = settings.times.filter((item) => item !== slot);
                    void submitUpdate({ ...toPayload(settings), times: nextTimes });
                  }}
                  icon={<CloseIcon />}
                  testID={`reminders-remove-${slot}`}
                />
              </View>
            ))}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canAddMoreTimes || updateMutation.isPending }}
              disabled={!canAddMoreTimes || updateMutation.isPending}
              onPress={() => setAddTimeModalVisible(true)}
              style={[styles.addTimeRow, styles.rowDivider]}
              testID="reminders-add-time-button"
            >
              <PlusIcon />
              <Text style={styles.addTimeLabel}>{t('reminders.addTime')}</Text>
            </Pressable>
            {!canAddMoreTimes ? (
              <Text style={styles.maxHint}>{t('reminders.maxTimesReached')}</Text>
            ) : null}
          </Card>
        ) : (
          <Card radius="sm" padding="lg" style={styles.intervalCard} testID="reminders-interval-card">
            <Text style={styles.sectionLabel}>{t('reminders.intervalLabel')}</Text>
            <View style={styles.chipRow}>
              {INTERVAL_OPTIONS_MINUTES.map((minutes) => {
                const selected = settings.interval_minutes === minutes;
                return (
                  <Chip
                    key={minutes}
                    label={t('reminders.intervalOption', { hours: minutes / 60 })}
                    selected={selected}
                    onPress={() => {
                      void submitUpdate({
                        ...toPayload(settings),
                        kind: 'interval',
                        interval_minutes: minutes,
                      });
                    }}
                    testID={`reminders-interval-${minutes}`}
                  />
                );
              })}
            </View>
            <Text style={styles.mutedCaption}>
              {t('reminders.intervalWindowLabel', {
                start: settings.interval_start,
                end: settings.interval_end,
              })}
            </Text>
          </Card>
        )}

        <Card radius="sm" padding="none">
          <Pressable
            accessibilityRole="button"
            onPress={() => setQuietModalVisible(true)}
            style={styles.settingRow}
            testID="reminders-quiet-hours-row"
          >
            <Text style={styles.settingLabel}>{t('reminders.quietHoursLabel')}</Text>
            <Text style={styles.settingValue}>
              {t('reminders.quietHoursValue', {
                start: settings.quiet_start,
                end: settings.quiet_end,
              })}
            </Text>
          </Pressable>

          <View style={[styles.settingRow, styles.rowDivider]}>
            <View style={styles.settingTextCol}>
              <Text style={styles.settingLabel}>{t('reminders.maxPerDayLabel')}</Text>
              <Text style={styles.settingValue} testID="reminders-max-value">
                {t('reminders.maxPerDayValue', { count: settings.max_per_day })}
              </Text>
            </View>
            <View style={styles.stepperGroup}>
              <IconButton
                accessibilityLabel={t('reminders.decreaseMaxLabel')}
                disabled={settings.max_per_day <= 1 || updateMutation.isPending}
                onPress={() => {
                  void submitUpdate({
                    ...toPayload(settings),
                    max_per_day: Math.max(1, settings.max_per_day - 1),
                  });
                }}
                icon={<MinusIcon />}
                testID="reminders-max-decrease"
              />
              <IconButton
                accessibilityLabel={t('reminders.increaseMaxLabel')}
                disabled={settings.max_per_day >= maxAllowed || updateMutation.isPending}
                onPress={() => {
                  void submitUpdate({
                    ...toPayload(settings),
                    max_per_day: Math.min(maxAllowed, settings.max_per_day + 1),
                  });
                }}
                icon={<PlusIcon />}
                testID="reminders-max-increase"
              />
            </View>
          </View>
        </Card>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (onNavigateToPaywall) {
              onNavigateToPaywall();
            } else {
              setSmartNoticeVisible((prev) => !prev);
            }
          }}
          style={styles.smartCard}
          testID="reminders-smart-card"
        >
          <SunIcon />
          <View style={styles.smartBody}>
            <View style={styles.smartTitleRow}>
              <Text style={styles.smartTitle}>{t('reminders.smartTitle')}</Text>
              <Chip label={t('profile.premiumBadge')} variant="premium" />
            </View>
            <Text style={styles.smartSubtitle}>{t('reminders.smartSubtitle')}</Text>
          </View>
        </Pressable>

        {smartNoticeVisible ? (
          <NoticeBanner
            variant="info"
            message={t('reminders.smartNotice')}
            dismissLabel={t('common.understood')}
            onDismiss={() => setSmartNoticeVisible(false)}
            testID="reminders-smart-notice"
          />
        ) : null}
      </ScrollView>

      <AppModal
        visible={addTimeModalVisible}
        title={t('reminders.addTimeModalTitle')}
        closeLabel={t('common.close')}
        onClose={() => setAddTimeModalVisible(false)}
        testID="reminders-add-time-modal"
      >
        <View style={styles.chipRow}>
          {availableCandidateTimes.map((slot) => (
            <Chip
              key={slot}
              label={slot}
              onPress={() => {
                setAddTimeModalVisible(false);
                void submitUpdate({
                  ...toPayload(settings),
                  times: [...settings.times, slot].sort(),
                });
              }}
              testID={`reminders-pick-${slot}`}
            />
          ))}
        </View>
      </AppModal>

      <AppModal
        visible={quietModalVisible}
        title={t('reminders.quietModalTitle')}
        closeLabel={t('common.close')}
        onClose={() => setQuietModalVisible(false)}
        testID="reminders-quiet-modal"
      >
        <View style={styles.modalBody}>
          <Text style={styles.mutedCaption}>{t('reminders.quietModalHint')}</Text>
          {QUIET_PRESETS.map((preset) => {
            const selected =
              settings.quiet_start === preset.start && settings.quiet_end === preset.end;
            return (
              <Button
                key={`${preset.start}-${preset.end}`}
                label={t('reminders.quietHoursValue', {
                  start: preset.start,
                  end: preset.end,
                })}
                variant={selected ? 'primary' : 'secondary'}
                onPress={() => {
                  setQuietModalVisible(false);
                  void submitUpdate({
                    ...toPayload(settings),
                    quiet_start: preset.start,
                    quiet_end: preset.end,
                  });
                }}
                testID={`reminders-quiet-${preset.start}-${preset.end}`}
              />
            );
          })}
        </View>
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    paddingHorizontal: theme.spacing.screenHorizontal,
    gap: theme.spacing.md,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingBottom: theme.spacing.safeBottom,
    gap: theme.spacing.md,
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: theme.sizes.primaryButtonMinHeight,
  },
  switchLabel: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
    flex: 1,
  },
  segmentTrack: {
    flexDirection: 'row',
    padding: theme.spacing.xxs,
    borderRadius: theme.radii.segmentTrack,
    backgroundColor: theme.colors.disabled,
    gap: theme.spacing.xxs,
  },
  segmentTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.segmentTab,
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
  },
  segmentTabSelected: {
    backgroundColor: theme.colors.surface,
  },
  segmentLabel: {
    ...theme.typography.label,
    color: theme.colors.mutedForeground,
  },
  segmentLabelSelected: {
    color: theme.colors.foreground,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: theme.sizes.primaryButtonMinHeight,
    paddingLeft: theme.spacing.lg,
    paddingRight: theme.spacing.xs,
  },
  rowDivider: {
    borderTopWidth: theme.sizes.borderWidthThin,
    borderTopColor: theme.colors.borderSubtle,
  },
  timeText: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  addTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: theme.sizes.primaryButtonMinHeight,
    paddingHorizontal: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  addTimeLabel: {
    ...theme.typography.bodyBold,
    color: theme.colors.primary,
  },
  maxHint: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
  },
  intervalCard: {
    gap: theme.spacing.md,
  },
  sectionLabel: {
    ...theme.typography.label,
    color: theme.colors.foreground,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  mutedCaption: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: theme.sizes.primaryButtonMinHeight,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.md,
  },
  settingTextCol: {
    flex: 1,
    gap: theme.spacing.xxs,
  },
  settingLabel: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  settingValue: {
    ...theme.typography.bodyMedium,
    color: theme.colors.mutedForeground,
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  smartCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.cardSm,
    backgroundColor: theme.colors.warningSoft,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.premiumSoft,
  },
  smartBody: {
    flex: 1,
    gap: theme.spacing.xxs,
  },
  smartTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  smartTitle: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  smartSubtitle: {
    ...theme.typography.caption,
    color: theme.colors.warningForeground,
  },
  modalBody: {
    gap: theme.spacing.md,
  },
});
