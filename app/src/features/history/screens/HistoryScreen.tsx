import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';

import { formatTimeHHmm, formatVolumeNumber } from '@/features/water-log/utils/formatters';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import type { HistoryDayItem, WaterLogItem } from '@/shared/api/types';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, Chip, IconButton, NoticeBanner, SkeletonBlock } from '@/shared/ui';

import {
  CheckTabIcon,
  HistoryBottleIcon,
  HistoryCupIcon,
  HistoryDropIcon,
  LockIcon,
  TrashIcon,
} from '../components/HistoryIcons';
import {
  useDeleteHistoryLogMutation,
  useHistoryPetQuery,
  useHistoryQuery,
  useUndoDeleteHistoryLogMutation,
} from '../hooks/useHistory';

export const HISTORY_UNDO_TOAST_DURATION_MS = 5000;

export interface HistoryScreenProps {
  onNavigateToHome?: () => void;
  onNavigateToDashboard?: () => void;
  onNavigateToPaywall?: () => void;
}

type HistoryPeriodTab = '7d' | '30d';

function parseLocalDate(dateStr: string): Date {
  const [yearPart, monthPart, dayPart] = dateStr.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return new Date();
  }
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function renderLogIcon(log: WaterLogItem) {
  if (log.drink === 'water') {
    if (log.container === 'bottle') {
      return <HistoryBottleIcon />;
    }
    if (log.container === 'cup') {
      return <HistoryCupIcon />;
    }
  }
  return <HistoryDropIcon />;
}

/**
 * Screen 10 (Histórico): faithful to History.html with 7-day chart, locked 30+ day tab, today log deletion, and 5s Undo (RF-22, RF-50).
 */
export function HistoryScreen({
  onNavigateToHome,
  onNavigateToDashboard,
  onNavigateToPaywall,
}: HistoryScreenProps = {}) {
  const { t, i18n } = useTranslation();

  const [activeTab, setActiveTab] = useState<HistoryPeriodTab>('7d');
  const [undoLog, setUndoLog] = useState<WaterLogItem | null>(null);
  const [mutationError, setMutationError] = useState<unknown | null>(null);

  const historyQuery = useHistoryQuery(7);
  const petQuery = useHistoryPetQuery();
  const deleteLogMutation = useDeleteHistoryLogMutation(7);
  const undoDeleteMutation = useUndoDeleteHistoryLogMutation(7);

  useEffect(() => {
    if (!undoLog) {
      return;
    }
    const timer = setTimeout(() => {
      setUndoLog(null);
    }, HISTORY_UNDO_TOAST_DURATION_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [undoLog]);

  const handleDeleteLog = async (log: WaterLogItem) => {
    setMutationError(null);
    setUndoLog(null);
    try {
      await deleteLogMutation.mutateAsync({ log });
      setUndoLog(log);
    } catch (error) {
      setMutationError(error);
    }
  };

  const handleUndoDelete = async () => {
    if (!undoLog) {
      return;
    }
    const logToRestore = undoLog;
    setUndoLog(null);
    setMutationError(null);
    try {
      await undoDeleteMutation.restoreLog(logToRestore);
    } catch (error) {
      setMutationError(error);
    }
  };

  const history = historyQuery.data;
  const petName = petQuery.data?.name ?? 'Pingo';

  const getChartCaption = (items: HistoryDayItem[], goalDays: number, loggedDaysCount: number) => {
    if (loggedDaysCount === 0) {
      return t('history.captionEmpty', { total: goalDays, name: petName });
    }

    const missedPastDays = items.filter((item) => !item.is_today && !item.has_log);
    if (missedPastDays.length === 0) {
      if (loggedDaysCount === items.length) {
        return t('history.captionAllLogged', { total: items.length, name: petName });
      }
      const todayMissing = items.find((item) => item.is_today && !item.has_log);
      if (todayMissing) {
        return t('history.captionSingleMissedGentle', {
          day: t('history.todayLabel'),
          name: petName,
        });
      }
      return t('history.captionAllLogged', { total: items.length, name: petName });
    }

    if (missedPastDays.length === 1) {
      const missedDay = missedPastDays[0]!;
      const dayOfWeek = parseLocalDate(missedDay.date).getDay();
      const dayName = t(`history.weekdaysFull.${dayOfWeek}`);
      if (missedDay.life_lost) {
        return t('history.captionSingleMissedLifeLost', { day: dayName, name: petName });
      }
      return t('history.captionSingleMissedGentle', { day: dayName, name: petName });
    }

    return t('history.captionMultiMissed', { count: missedPastDays.length, name: petName });
  };

  const renderLogTitle = (log: WaterLogItem) => {
    const formattedVolume = formatVolumeNumber(log.volume_ml, i18n.language);
    if (log.drink !== 'water') {
      return t('history.logTitleDrink', {
        drink: t(`logSheet.drinks.${log.drink}`),
        volume: formattedVolume,
      });
    }
    if (log.container === 'bottle') {
      return t('history.logTitleBottle', { volume: formattedVolume });
    }
    if (log.container === 'custom') {
      return t('history.logTitleCustom', { volume: formattedVolume });
    }
    return t('history.logTitleCup', { volume: formattedVolume });
  };

  const todayItem = history?.items.find((item) => item.is_today);
  const todayTotalMl =
    todayItem?.total_ml ??
    history?.today_logs.reduce((sum, item) => sum + item.volume_ml, 0) ??
    0;

  const isCompletelyEmpty =
    Boolean(history) && history!.logged_days_count === 0 && history!.today_logs.length === 0;

  const maxChartVolume = history
    ? Math.max(
        history.goal_ml * 1.25,
        ...history.items.map((item) => item.total_ml),
        1,
      )
    : 2500;
  const goalLineTop = history
    ? Math.max(
        0,
        Math.min(
          theme.sizes.chartBarMaxHeight - theme.sizes.borderWidthSelected,
          Math.round((1 - history.goal_ml / maxChartVolume) * theme.sizes.chartBarMaxHeight),
        ),
      )
    : 28;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text accessibilityRole="header" style={styles.title} testID="history-screen-title">
          {t('history.title')}
        </Text>

        <View
          accessibilityRole="tablist"
          accessibilityLabel={t('history.periodLabel')}
          style={styles.segmentTrack}
        >
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === '7d' }}
            onPress={() => setActiveTab('7d')}
            style={[
              styles.segmentTab,
              activeTab === '7d' ? styles.segmentTabActive : undefined,
            ]}
            testID="history-tab-7d"
          >
            {activeTab === '7d' ? <CheckTabIcon color={theme.colors.foreground} /> : null}
            <Text
              style={[
                styles.segmentTabText,
                activeTab === '7d' ? styles.segmentTabTextActive : undefined,
              ]}
            >
              {t('history.tab7Days')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === '30d' }}
            onPress={() => {
              if (onNavigateToDashboard) {
                onNavigateToDashboard();
              } else {
                setActiveTab('30d');
              }
            }}
            style={[
              styles.segmentTab,
              activeTab === '30d' ? styles.segmentTabActive : undefined,
            ]}
            testID="history-tab-30d"
          >
            <LockIcon
              color={activeTab === '30d' ? theme.colors.foreground : theme.colors.mutedForeground}
            />
            <Text
              style={[
                styles.segmentTabText,
                activeTab === '30d' ? styles.segmentTabTextActive : undefined,
              ]}
            >
              {t('history.tab30Days')}
            </Text>
          </Pressable>
        </View>

        {activeTab === '30d' ? (
          <Card radius="default" padding="lg" style={styles.premiumCard} testID="history-premium-locked-card">
            <View style={styles.premiumChipRow}>
              <Chip label={t('history.premiumBadge')} variant="premium" />
            </View>
            <Text accessibilityRole="header" style={styles.premiumTitle}>
              {t('history.premiumTitle')}
            </Text>
            <Text style={styles.premiumBody}>{t('history.premiumBody')}</Text>
            {onNavigateToPaywall ? (
              <Button
                variant="primary"
                fullWidth
                label={t('premium.paywall.subscribeButton')}
                onPress={onNavigateToPaywall}
                testID="history-premium-subscribe-button"
              />
            ) : null}
            <Button
              variant="secondary"
              fullWidth
              label={t('history.premiumBackTo7Days')}
              onPress={() => setActiveTab('7d')}
              testID="history-premium-back-button"
            />
          </Card>
        ) : historyQuery.isLoading && !history ? (
          <View style={styles.loadingBlock} testID="history-loading-skeleton">
            <SkeletonBlock
              height={theme.sizes.mascotHeroSize}
              borderRadius={theme.radii.card}
              accessibilityLabel={t('common.loading')}
            />
            <SkeletonBlock
              height={theme.sizes.skeletonCardHeight}
              borderRadius={theme.radii.card}
            />
          </View>
        ) : historyQuery.isError && !history ? (
          <View testID="history-error-banner">
            <NoticeBanner
              variant={isNetworkError(historyQuery.error) ? 'warning' : 'error'}
              message={t(mapErrorToTranslationKey(historyQuery.error))}
              actionLabel={t('common.retry')}
              onAction={() => {
                void historyQuery.refetch();
              }}
            />
          </View>
        ) : history ? (
          <>
            {mutationError ? (
              <NoticeBanner
                variant={isNetworkError(mutationError) ? 'warning' : 'error'}
                message={t(mapErrorToTranslationKey(mutationError))}
                dismissLabel={t('common.understood')}
                onDismiss={() => setMutationError(null)}
                testID="history-mutation-error"
              />
            ) : null}

            <Card radius="default" padding="lg" style={styles.chartCard} testID="history-chart-card">
              <View style={styles.chartHeader}>
                <Text style={styles.chartHeaderTitle} testID="history-logged-days-summary">
                  {t('history.loggedDaysTitle', {
                    count: history.logged_days_count,
                    total: history.days,
                  })}
                </Text>
                <Text style={styles.chartGoalCaption}>
                  {t('history.goalCaption', {
                    goal: formatVolumeNumber(history.goal_ml, i18n.language),
                  })}
                </Text>
              </View>

              <View style={styles.chartPlotWrapper}>
                <View
                  pointerEvents="none"
                  style={[styles.goalLineContainer, { top: goalLineTop }]}
                  testID="history-goal-line"
                >
                  <Svg height={theme.sizes.borderWidthSelected} width="100%">
                    <Line
                      x1="0"
                      y1="1"
                      x2="100%"
                      y2="1"
                      stroke={theme.colors.chartGoalLine}
                      strokeWidth={theme.sizes.borderWidthSelected}
                      strokeDasharray="6 4"
                    />
                  </Svg>
                </View>

                <View style={styles.barsRow}>
                  {history.items.map((item) => {
                    const dayOfWeek = parseLocalDate(item.date).getDay();
                    const shortLabel = item.is_today
                      ? t('history.todayLabel')
                      : t(`history.weekdaysShort.${dayOfWeek}`);
                    const accessibleDay = item.is_today
                      ? t('history.todayLabel')
                      : t(`history.weekdaysFull.${dayOfWeek}`);
                    const accessibilityLabel = item.has_log
                      ? t('history.barDayLoggedLabel', {
                          day: accessibleDay,
                          volume: item.total_ml,
                        })
                      : t('history.barDayEmptyLabel', { day: accessibleDay });

                    const barHeight = item.has_log
                      ? Math.max(
                          theme.sizes.chartMinBarHeight,
                          Math.round((item.total_ml / maxChartVolume) * theme.sizes.chartBarMaxHeight),
                        )
                      : theme.sizes.chartMissingHeight;

                    return (
                      <View
                        key={item.date}
                        accessible
                        accessibilityRole="image"
                        accessibilityLabel={accessibilityLabel}
                        style={styles.barColumn}
                        testID={`history-bar-${item.date}`}
                      >
                        <View style={styles.barTrack}>
                          {item.has_log ? (
                            <View
                              style={[
                                styles.barFill,
                                {
                                  height: barHeight,
                                  backgroundColor: item.is_today
                                    ? theme.colors.primary
                                    : theme.colors.chartBar,
                                },
                              ]}
                              testID={`history-bar-fill-${item.date}`}
                            />
                          ) : (
                            <View
                              style={[styles.barMissing, { height: barHeight }]}
                              testID={`history-bar-missing-${item.date}`}
                            />
                          )}
                        </View>
                        <Text
                          style={[
                            styles.barDayLabel,
                            item.is_today ? styles.barTodayLabel : undefined,
                          ]}
                        >
                          {shortLabel}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>

              <Text style={styles.chartCaption} testID="history-chart-caption">
                {getChartCaption(history.items, history.days, history.logged_days_count)}
              </Text>
            </Card>

            {undoLog ? (
              <View
                accessibilityLiveRegion="polite"
                style={styles.undoToast}
                testID="history-undo-toast"
              >
                <Text style={styles.undoToastText}>
                  {t('history.undoDeletedToast', {
                    volume: formatVolumeNumber(undoLog.volume_ml, i18n.language),
                  })}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('home.undo')}
                  onPress={() => {
                    void handleUndoDelete();
                  }}
                  style={({ pressed }) => [styles.undoButton, pressed && { opacity: 0.75 }]}
                  testID="history-undo-button"
                >
                  <Text style={styles.undoButtonText}>{t('home.undo')}</Text>
                </Pressable>
              </View>
            ) : null}

            {isCompletelyEmpty ? (
              <Card radius="default" padding="lg" style={styles.emptyCard} testID="history-empty-state">
                <Text style={styles.emptyTitle}>{t('history.emptyTitle')}</Text>
                <Text style={styles.emptyBody}>{t('history.emptyBody')}</Text>
                {onNavigateToHome ? (
                  <Button
                    variant="secondary"
                    fullWidth
                    label={t('history.emptyCta')}
                    onPress={onNavigateToHome}
                    testID="history-empty-home-button"
                  />
                ) : null}
              </Card>
            ) : (
              <View style={styles.todaySection}>
                <View style={styles.todayHeaderRow}>
                  <Text style={styles.todayHeaderTitle} testID="history-today-header">
                    {t('history.todayHeader', {
                      volume: formatVolumeNumber(todayTotalMl, i18n.language),
                    })}
                  </Text>
                  <Text style={styles.deleteHint}>{t('history.deleteHint')}</Text>
                </View>

                {history.today_logs.length === 0 ? (
                  <Text style={styles.todayEmptyText} testID="history-today-empty">
                    {t('history.todayEmpty')}
                  </Text>
                ) : (
                  <View style={styles.logsList} testID="history-today-logs-list">
                    {history.today_logs.map((log) => {
                      const timeLabel = formatTimeHHmm(log.logged_at, i18n.language);
                      return (
                        <View
                          key={log.id}
                          style={styles.logRow}
                          testID={`history-log-row-${log.id}`}
                        >
                          <View style={styles.logIconBox}>{renderLogIcon(log)}</View>
                          <Text style={styles.logTitle}>{renderLogTitle(log)}</Text>
                          <Text style={styles.logTime}>{timeLabel}</Text>
                          <IconButton
                            variant="ghost"
                            accessibilityLabel={t('history.deleteLogLabel', { time: timeLabel })}
                            icon={<TrashIcon />}
                            disabled={deleteLogMutation.isPending}
                            onPress={() => {
                              void handleDeleteLog(log);
                            }}
                            testID={`history-delete-${log.id}`}
                          />
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}
          </>
        ) : null}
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
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.md,
  },
  title: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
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
    minHeight: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.segmentTab,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
  },
  segmentTabActive: {
    backgroundColor: theme.colors.surface,
  },
  segmentTabText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  segmentTabTextActive: {
    ...theme.typography.rowTitle,
    color: theme.colors.foreground,
  },
  premiumCard: {
    gap: theme.spacing.md,
  },
  premiumChipRow: {
    alignItems: 'flex-start',
  },
  premiumTitle: {
    ...theme.typography.subHeaderTitle,
    color: theme.colors.foreground,
  },
  premiumBody: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
  },
  loadingBlock: {
    gap: theme.spacing.md,
  },
  chartCard: {
    gap: theme.spacing.mlg,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  chartHeaderTitle: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  chartGoalCaption: {
    ...theme.typography.chipLabel,
    color: theme.colors.mutedForeground,
  },
  chartPlotWrapper: {
    position: 'relative',
  },
  goalLineContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1,
  },
  barsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  barColumn: {
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  barTrack: {
    width: theme.sizes.chartBarWidth,
    height: theme.sizes.chartBarMaxHeight,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: theme.sizes.chartBarWidth,
    borderRadius: theme.radii.chartBar,
  },
  barMissing: {
    width: theme.sizes.chartBarWidth,
    borderRadius: theme.radii.chartBar,
    borderWidth: theme.sizes.borderWidthSelected,
    borderStyle: 'dashed',
    borderColor: theme.colors.inputBorder,
  },
  barDayLabel: {
    ...theme.typography.tabLabel,
    color: theme.colors.mutedForeground,
  },
  barTodayLabel: {
    ...theme.typography.tabLabelSelected,
    color: theme.colors.foreground,
  },
  chartCaption: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  undoToast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.toastBackground,
    borderRadius: theme.radii.button,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  undoToastText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.toastForeground,
    flex: 1,
  },
  undoButton: {
    minHeight: theme.sizes.minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.sm,
  },
  undoButtonText: {
    ...theme.typography.labelStrong,
    color: theme.colors.toastAction,
  },
  emptyCard: {
    gap: theme.spacing.md,
  },
  emptyTitle: {
    ...theme.typography.subHeaderTitle,
    color: theme.colors.foreground,
  },
  emptyBody: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
  },
  todaySection: {
    marginTop: theme.spacing.xxs,
    gap: theme.spacing.xs,
  },
  todayHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  todayHeaderTitle: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  deleteHint: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  todayEmptyText: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
    paddingVertical: theme.spacing.sm,
  },
  logsList: {
    marginTop: theme.spacing.xxs,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: theme.sizes.primaryButtonMinHeight,
    gap: theme.spacing.md,
    borderTopWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.borderSubtle,
    paddingVertical: theme.spacing.xxs,
  },
  logIconBox: {
    width: theme.sizes.chartRowIconBox,
    height: theme.sizes.chartRowIconBox,
    borderRadius: theme.radii.chartLogIcon,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logTitle: {
    ...theme.typography.rowTitle,
    color: theme.colors.foreground,
    flex: 1,
  },
  logTime: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
  },
});
