import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDashboardQuery } from '@/features/subscription/hooks/usePremium';
import { ApiError, isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { theme } from '@/shared/theme/tokens';
import {
  Button,
  Card,
  Chip,
  NoticeBanner,
  ProgressBar,
  ScreenHeader,
  SkeletonBlock,
} from '@/shared/ui';

export interface DashboardScreenProps {
  onBack?: () => void;
  onRequirePremium?: () => void;
}

/**
 * Screen 19 (Painel de constância): faithful to Dashboard.html (RF-51 to RF-53).
 */
export function DashboardScreen({ onBack, onRequirePremium }: DashboardScreenProps) {
  const { t } = useTranslation();
  const dashboardQuery = useDashboardQuery();

  if (dashboardQuery.isLoading && !dashboardQuery.data) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader
          title={t('premium.dashboard.title')}
          onBack={onBack}
          backLabel={t('common.back')}
        />
        <View style={styles.content} testID="dashboard-loading">
          <SkeletonBlock
            height={theme.sizes.skeletonCardHeight}
            borderRadius={theme.radii.cardSm}
            accessibilityLabel={t('common.loading')}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (dashboardQuery.isError) {
    const isPremiumRequired =
      dashboardQuery.error instanceof ApiError && dashboardQuery.error.code === 'PREMIUM_REQUIRED';
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader
          title={t('premium.dashboard.title')}
          onBack={onBack}
          backLabel={t('common.back')}
          rightSlot={
            isPremiumRequired ? (
              <Chip label={t('profile.premiumBadge')} variant="premium" />
            ) : undefined
          }
        />
        <View style={[styles.content, isPremiumRequired && styles.premiumGateContent]}>
          {isPremiumRequired ? (
            <Card radius="default" padding="lg" style={styles.premiumGateCard} testID="dashboard-error-banner">
              <Chip label={t('profile.premiumBadge')} variant="premium" />
              <Text style={styles.premiumGateTitle}>{t('history.premiumTitle')}</Text>
              <Text style={styles.premiumGateBody}>
                {t(mapErrorToTranslationKey(dashboardQuery.error))}
              </Text>
              <Button
                label={t('premium.paywall.subscribeButton')}
                variant="primary"
                fullWidth
                onPress={() => {
                  onRequirePremium?.();
                }}
                testID="dashboard-error-banner-action"
              />
            </Card>
          ) : (
            <NoticeBanner
              variant={isNetworkError(dashboardQuery.error) ? 'warning' : 'error'}
              message={t(mapErrorToTranslationKey(dashboardQuery.error))}
              actionLabel={t('common.retry')}
              onAction={() => {
                void dashboardQuery.refetch();
              }}
              testID="dashboard-error-banner"
            />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const data = dashboardQuery.data;
  if (!data) {
    return null;
  }

  const handleShareWeekly = async () => {
    await Share.share({
      title: t('premium.dashboard.shareTitle'),
      message: t('premium.dashboard.shareMessage', {
        streak: data.current_streak,
        best: data.best_streak,
        logged: data.logged_days_in_month,
      }),
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title={t('premium.dashboard.title')}
        onBack={onBack}
        backLabel={t('common.back')}
        rightSlot={<Chip label={t('profile.premiumBadge')} variant="premium" />}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.kpiGrid}>
          <Card radius="sm" padding="md" style={styles.kpiCard}>
            <Text style={styles.kpiNumber}>
              {t('premium.dashboard.daysValue', { count: data.current_streak })}
            </Text>
            <Text style={styles.kpiLabel}>{t('premium.dashboard.currentStreak')}</Text>
          </Card>
          <Card radius="sm" padding="md" style={styles.kpiCard}>
            <Text style={styles.kpiNumber}>
              {t('premium.dashboard.daysValue', { count: data.best_streak })}
            </Text>
            <Text style={styles.kpiLabel}>{t('premium.dashboard.bestStreak')}</Text>
          </Card>
          <Card radius="sm" padding="md" style={styles.kpiCard}>
            <Text style={styles.kpiNumber}>
              {t('premium.dashboard.monthRatio', {
                logged: data.logged_days_in_month,
                elapsed: data.elapsed_days_in_month,
              })}
            </Text>
            <Text style={styles.kpiLabel}>{t('premium.dashboard.loggedDays')}</Text>
          </Card>
          <Card radius="sm" padding="md" style={styles.kpiCard}>
            <Text style={styles.kpiNumber}>
              {data.previous_month_delta >= 0
                ? `+${data.previous_month_delta}`
                : `${data.previous_month_delta}`}
            </Text>
            <Text style={styles.kpiLabel}>{t('premium.dashboard.vsPreviousMonth')}</Text>
          </Card>
        </View>

        <Card radius="default" padding="lg" style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>{data.month}</Text>
          <View style={styles.calendarGrid}>
            {data.calendar_days.map((item) => (
              <View
                key={item.date}
                accessibilityRole="image"
                accessibilityLabel={t(`premium.dashboard.dayStatus.${item.status}`, {
                  day: item.day,
                })}
                style={[
                  styles.calendarCell,
                  item.status === 'logged'
                    ? styles.calendarLogged
                    : item.status === 'missed'
                      ? styles.calendarMissed
                      : styles.calendarFuture,
                ]}
              >
                <Text
                  style={[
                    styles.calendarText,
                    item.status === 'logged' ? styles.calendarTextLogged : undefined,
                  ]}
                >
                  {item.day}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        <Card radius="default" padding="lg" style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>{t('premium.dashboard.periodsTitle')}</Text>
          {!data.has_enough_data ? (
            <Text style={styles.mutedText} testID="dashboard-insufficient-data">
              {t('premium.dashboard.notEnoughData')}
            </Text>
          ) : (
            <>
              {data.periods.map((stat) => (
                <View key={stat.period} style={styles.periodRow}>
                  <Text style={styles.periodLabel}>
                    {t(`premium.dashboard.period.${stat.period}`)}
                  </Text>
                  <View style={styles.periodBarWrap}>
                    <ProgressBar
                      value={stat.percentage}
                      max={100}
                      accessibilityLabel={`${t(`premium.dashboard.period.${stat.period}`)}: ${stat.percentage}%`}
                    />
                  </View>
                  <Text style={styles.periodPct}>{`${stat.percentage}%`}</Text>
                </View>
              ))}
              {data.weakest_period ? (
                <NoticeBanner
                  variant="warning"
                  message={t('premium.dashboard.weakestHint', {
                    period: t(`premium.dashboard.period.${data.weakest_period}`),
                  })}
                  testID="dashboard-weakest-banner"
                />
              ) : null}
            </>
          )}
        </Card>

        <Button
          label={t('premium.dashboard.shareButton')}
          variant="secondary"
          onPress={() => {
            void handleShareWeekly();
          }}
          testID="dashboard-share-button"
        />
      </ScrollView>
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
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.smd,
  },
  kpiCard: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: theme.spacing.xxs,
  },
  kpiNumber: {
    ...theme.typography.sectionTitle,
    color: theme.colors.foreground,
  },
  kpiLabel: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  sectionCard: {
    gap: theme.spacing.md,
  },
  sectionTitle: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  calendarCell: {
    width: theme.sizes.chartRowIconBox,
    height: theme.sizes.tabIconContainerHeight,
    borderRadius: theme.radii.chartBar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarLogged: {
    backgroundColor: theme.colors.primary,
  },
  calendarMissed: {
    backgroundColor: theme.colors.surface,
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.inputBorder,
    borderStyle: 'dashed',
  },
  calendarFuture: {
    backgroundColor: theme.colors.surface,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.borderSubtle,
  },
  calendarText: {
    ...theme.typography.caption,
    color: theme.colors.foreground,
  },
  calendarTextLogged: {
    color: theme.colors.primaryForeground,
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  periodLabel: {
    ...theme.typography.caption,
    color: theme.colors.foreground,
    width: theme.sizes.logButtonMinHeight,
  },
  periodBarWrap: {
    flex: 1,
  },
  periodPct: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'right',
    minWidth: theme.sizes.chartRowIconBox,
  },
  mutedText: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
  },
  premiumGateContent: {
    flex: 1,
    justifyContent: 'center',
  },
  premiumGateCard: {
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  premiumGateTitle: {
    ...theme.typography.sectionTitle,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  premiumGateBody: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
});
