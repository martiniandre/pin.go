import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Line } from 'react-native-svg';

import {
  LogSheetModal,
  type LogSheetSubmitPayload,
} from '@/features/water-log/components/LogSheetModal';
import { useCreateWaterLogMutation } from '@/features/water-log/hooks/useWaterLog';
import { formatTimeHHmm, formatVolumeNumber } from '@/features/water-log/utils/formatters';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import type { HistoryDayItem, WaterLogItem } from '@/shared/api/types';
import { triggerLightHaptic, triggerSelectionHaptic } from '@/shared/lib/haptics';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, IconButton, NoticeBanner, SkeletonBlock } from '@/shared/ui';

import {
  CalendarIcon,
  CheckTabIcon,
  ChevronRightIcon,
  HistoryBottleIcon,
  HistoryCupIcon,
  HistoryDropIcon,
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

function formatShortDayMonth(dateStr: string): string {
  const [, monthPart, dayPart] = dateStr.split('-');
  if (!monthPart || !dayPart) {
    return dateStr;
  }
  return `${dayPart}/${monthPart}`;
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
 * Screen 10 (Histórico): interactive 7-day / scrollable 30-day chart with tap-to-inspect day details,
 * consistency dashboard shortcut, pull-to-refresh, today log deletion, and 5s Undo (RF-22, RF-50).
 */
export function HistoryScreen({
  onNavigateToHome,
  onNavigateToDashboard,
}: HistoryScreenProps = {}) {
  const { t, i18n } = useTranslation();

  const [activeTab, setActiveTab] = useState<HistoryPeriodTab>('7d');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [undoLog, setUndoLog] = useState<WaterLogItem | null>(null);
  const [mutationError, setMutationError] = useState<unknown | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [retroDate, setRetroDate] = useState<string | null>(null);
  const [weeklySummaryDismissed, setWeeklySummaryDismissed] = useState(false);
  const chartScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  const activeDays = activeTab === '30d' ? 30 : 7;
  const historyQuery = useHistoryQuery(activeDays);
  const petQuery = useHistoryPetQuery();
  const deleteLogMutation = useDeleteHistoryLogMutation(activeDays);
  const undoDeleteMutation = useUndoDeleteHistoryLogMutation(activeDays);
  const createWaterLogMutation = useCreateWaterLogMutation();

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

  const history = historyQuery.data;
  const petName = petQuery.data?.name ?? 'Pingo';
  const streakDays = petQuery.data?.streak ?? 0;

  const selectedDayItem = useMemo<HistoryDayItem | null>(() => {
    if (!history || history.items.length === 0) {
      return null;
    }
    if (selectedDate) {
      const match = history.items.find((item) => item.date === selectedDate);
      if (match) {
        return match;
      }
    }
    return (
      history.items.find((item) => item.is_today) ??
      history.items[history.items.length - 1] ??
      null
    );
  }, [history, selectedDate]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([historyQuery.refetch(), petQuery.refetch()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleRetroSubmit = async (payload: LogSheetSubmitPayload) => {
    setRetroDate(null);
    setMutationError(null);
    try {
      await createWaterLogMutation.logWater({
        volume_ml: payload.volume_ml,
        container: payload.container,
        drink: payload.drink,
        logged_at: payload.logged_at,
        source: 'tap',
        isToday: false,
      });
      triggerLightHaptic();
      await Promise.all([historyQuery.refetch(), petQuery.refetch()]);
    } catch (error) {
      setMutationError(error);
    }
  };

  const handleShareWeeklySummary = async () => {
    if (!history) {
      return;
    }
    await Share.share({
      title: t('history.weeklySummaryTitle'),
      message: t('history.weeklySummaryShare', {
        count: history.logged_days_count,
        total: history.days,
        name: petName,
      }),
    });
  };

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

  const goalMetDaysCount = useMemo(
    () => (history ? history.items.filter((item) => item.goal_met).length : 0),
    [history],
  );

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

  const isScrollableChart = activeTab === '30d' && (history?.items.length ?? 0) > 7;

  const renderBarItem = (item: HistoryDayItem) => {
    const dayOfWeek = parseLocalDate(item.date).getDay();
    const shortLabel = item.is_today
      ? t('history.todayLabel')
      : isScrollableChart
        ? formatShortDayMonth(item.date)
        : t(`history.weekdaysShort.${dayOfWeek}`);
    const accessibleDay = item.is_today
      ? t('history.todayLabel')
      : `${t(`history.weekdaysFull.${dayOfWeek}`)}, ${formatShortDayMonth(item.date)}`;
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

    const isSelected = selectedDayItem?.date === item.date;

    return (
      <Pressable
        key={item.date}
        accessible
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={accessibilityLabel}
        onPress={() => {
          triggerSelectionHaptic();
          setSelectedDate(item.date);
        }}
        style={[
          styles.barColumn,
          isScrollableChart ? styles.barColumnScrollable : undefined,
          isSelected ? styles.barColumnSelected : undefined,
        ]}
        testID={`history-bar-${item.date}`}
      >
        <View style={styles.barTrack}>
          {item.has_log ? (
            <View
              style={[
                styles.barFill,
                {
                  height: barHeight,
                  backgroundColor:
                    isSelected || item.is_today
                      ? theme.colors.primary
                      : theme.colors.chartBar,
                },
              ]}
              testID={`history-bar-fill-${item.date}`}
            />
          ) : (
            <View
              style={[
                styles.barMissing,
                { height: barHeight },
                isSelected ? styles.barMissingSelected : undefined,
              ]}
              testID={`history-bar-missing-${item.date}`}
            />
          )}
        </View>
        <Text
          numberOfLines={1}
          style={[
            styles.barDayLabel,
            isSelected || item.is_today ? styles.barTodayLabel : undefined,
          ]}
        >
          {shortLabel}
        </Text>
      </Pressable>
    );
  };

  const renderSelectedDayDetail = (day: HistoryDayItem) => {
    const dayOfWeek = parseLocalDate(day.date).getDay();
    const dayTitle = day.is_today
      ? `${t('history.todayLabel')} · ${formatShortDayMonth(day.date)}`
      : `${t(`history.weekdaysFull.${dayOfWeek}`)} · ${formatShortDayMonth(day.date)}`;

    return (
      <View style={styles.selectedDayCard} testID="history-selected-day-detail">
        <View style={styles.selectedDayHeader}>
          <Text style={styles.selectedDayTitle}>{dayTitle}</Text>
          {day.goal_met ? (
            <View style={styles.goalMetBadge}>
              <Text style={styles.goalMetBadgeText}>{t('history.goalMetBadge')}</Text>
            </View>
          ) : null}
        </View>
        {day.has_log ? (
          <Text style={styles.selectedDayMetrics}>
            {t('history.selectedDayLogged', {
              volume: formatVolumeNumber(day.total_ml, i18n.language),
              count: day.logs_count,
            })}
          </Text>
        ) : (
          <View style={styles.selectedDayEmptyRow}>
            <Text style={styles.selectedDayMetricsMuted}>
              {day.is_today ? t('history.todayEmpty') : t('history.selectedDayEmpty')}
            </Text>
            {!day.is_today ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setRetroDate(day.date)}
                testID="history-retro-log-button"
              >
                <Text style={styles.retroLogLink}>{t('history.retroLogCta')}</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void handleRefresh();
            }}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
          />
        }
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
            onPress={() => {
              setActiveTab('7d');
              setSelectedDate(null);
            }}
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
              setActiveTab('30d');
              setSelectedDate(null);
            }}
            style={[
              styles.segmentTab,
              activeTab === '30d' ? styles.segmentTabActive : undefined,
            ]}
            testID="history-tab-30d"
          >
            {activeTab === '30d' ? <CheckTabIcon color={theme.colors.foreground} /> : null}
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

        {historyQuery.isLoading && !history ? (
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

            {activeTab === '7d' && history.logged_days_count > 0 && !weeklySummaryDismissed ? (
              <View style={styles.weeklySummaryBanner} testID="history-weekly-summary">
                <Text style={styles.weeklySummaryText}>
                  {t('history.weeklySummaryBody', {
                    count: history.logged_days_count,
                    total: history.days,
                    name: petName,
                  })}
                </Text>
                <View style={styles.weeklySummaryActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void handleShareWeeklySummary();
                    }}
                    testID="history-weekly-share-button"
                  >
                    <Text style={styles.weeklySummaryLink}>{t('history.weeklySummaryShareCta')}</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setWeeklySummaryDismissed(true)}
                    testID="history-weekly-dismiss-button"
                  >
                    <Text style={styles.weeklySummaryDismiss}>{t('common.close')}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={styles.statsStrip} testID="history-stats-strip">
              <View style={styles.statPill}>
                <Text style={styles.statValue}>
                  {history.logged_days_count}/{history.days}
                </Text>
                <Text style={styles.statLabel}>{t('history.statLoggedDays')}</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={styles.statValue}>{streakDays}</Text>
                <Text style={styles.statLabel}>{t('history.statStreak')}</Text>
              </View>
              <View style={styles.statPill}>
                <Text style={styles.statValue}>{goalMetDaysCount}</Text>
                <Text style={styles.statLabel}>{t('history.statGoalDays')}</Text>
              </View>
            </View>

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

              {isScrollableChart ? (
                <ScrollView
                  ref={chartScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.barsScrollContent}
                  onContentSizeChange={() => {
                    chartScrollRef.current?.scrollToEnd({ animated: false });
                  }}
                  testID="history-chart-scroll"
                >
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
                    <View style={styles.barsRowScrollable}>
                      {history.items.map(renderBarItem)}
                    </View>
                  </View>
                </ScrollView>
              ) : (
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

                  <View style={styles.barsRow}>{history.items.map(renderBarItem)}</View>
                </View>
              )}

              {selectedDayItem ? renderSelectedDayDetail(selectedDayItem) : null}

              <Text style={styles.chartCaption} testID="history-chart-caption">
                {getChartCaption(history.items, history.days, history.logged_days_count)}
              </Text>
            </Card>

            {onNavigateToDashboard ? (
              <Pressable
                accessibilityRole="button"
                onPress={onNavigateToDashboard}
                style={({ pressed }) => [pressed && styles.dashboardCardPressed]}
                testID="history-dashboard-card"
              >
                <Card radius="md" padding="md" style={styles.dashboardCard}>
                  <View style={styles.dashboardIconBox}>
                    <CalendarIcon />
                  </View>
                  <View style={styles.dashboardTextBlock}>
                    <Text style={styles.dashboardTitle}>{t('history.dashboardCardTitle')}</Text>
                    <Text style={styles.dashboardSubtitle}>
                      {t('history.dashboardCardSubtitle')}
                    </Text>
                  </View>
                  <ChevronRightIcon />
                </Card>
              </Pressable>
            ) : null}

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
              <Card radius="default" padding="lg" style={styles.todayCard}>
                <View style={styles.todayHeaderRow}>
                  <Text style={styles.todayHeaderTitle} testID="history-today-header">
                    {t('history.todayHeader', {
                      volume: formatVolumeNumber(todayTotalMl, i18n.language),
                    })}
                  </Text>
                  {history.today_logs.length > 0 ? (
                    <Text style={styles.deleteHint}>{t('history.deleteHint')}</Text>
                  ) : null}
                </View>

                {history.today_logs.length === 0 ? (
                  <View style={styles.todayEmptyBlock}>
                    <Text style={styles.todayEmptyText} testID="history-today-empty">
                      {t('history.todayEmpty')}
                    </Text>
                    {onNavigateToHome ? (
                      <Button
                        variant="secondary"
                        fullWidth
                        label={t('history.emptyCta')}
                        onPress={onNavigateToHome}
                        testID="history-today-home-button"
                      />
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.logsList} testID="history-today-logs-list">
                    {history.today_logs.map((log, index) => {
                      const timeLabel = formatTimeHHmm(log.logged_at, i18n.language);
                      return (
                        <View
                          key={log.id}
                          style={[
                            styles.logRow,
                            index === 0 ? styles.logRowFirst : undefined,
                          ]}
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
              </Card>
            )}
          </>
        ) : null}
      </ScrollView>

      <LogSheetModal
        visible={Boolean(retroDate)}
        fixedDate={retroDate}
        isSubmitting={createWaterLogMutation.isPending}
        onClose={() => setRetroDate(null)}
        onSubmit={(payload) => {
          void handleRetroSubmit(payload);
        }}
      />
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
  statsStrip: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  statPill: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.button,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.borderSubtle,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    alignItems: 'center',
    gap: theme.spacing.xxxs,
  },
  statValue: {
    ...theme.typography.subHeaderTitle,
    color: theme.colors.foreground,
  },
  statLabel: {
    ...theme.typography.tabLabel,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  loadingBlock: {
    gap: theme.spacing.md,
  },
  chartCard: {
    gap: theme.spacing.md,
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
  barsScrollContent: {
    paddingRight: theme.spacing.xs,
  },
  barsRowScrollable: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: theme.spacing.xs,
  },
  barColumn: {
    alignItems: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
    paddingHorizontal: theme.spacing.xxs,
    borderRadius: theme.radii.segmentTab,
  },
  barColumnScrollable: {
    minWidth: theme.sizes.minTouchTarget,
  },
  barColumnSelected: {
    backgroundColor: theme.colors.primarySoft,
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
  barMissingSelected: {
    borderColor: theme.colors.primary,
  },
  barDayLabel: {
    ...theme.typography.tabLabel,
    color: theme.colors.mutedForeground,
  },
  barTodayLabel: {
    ...theme.typography.tabLabelSelected,
    color: theme.colors.foreground,
  },
  selectedDayCard: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radii.input,
    paddingVertical: theme.spacing.smd,
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.xxs,
  },
  selectedDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    flexWrap: 'wrap',
  },
  selectedDayTitle: {
    ...theme.typography.rowTitle,
    color: theme.colors.foreground,
  },
  goalMetBadge: {
    backgroundColor: theme.colors.successSoft,
    borderRadius: theme.radii.chip,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xxxs,
  },
  goalMetBadgeText: {
    ...theme.typography.tabLabelSelected,
    color: theme.colors.successForeground,
  },
  selectedDayMetrics: {
    ...theme.typography.bodySmall,
    color: theme.colors.foreground,
  },
  selectedDayMetricsMuted: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
  },
  chartCaption: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  dashboardCardPressed: {
    opacity: 0.85,
  },
  dashboardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  dashboardIconBox: {
    width: theme.sizes.notifPreviewIconBox,
    height: theme.sizes.notifPreviewIconBox,
    borderRadius: theme.radii.chartLogIcon,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashboardTextBlock: {
    flex: 1,
    gap: theme.spacing.xxxs,
  },
  dashboardTitle: {
    ...theme.typography.rowTitle,
    color: theme.colors.foreground,
  },
  dashboardSubtitle: {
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
  todayCard: {
    gap: theme.spacing.sm,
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
  todayEmptyBlock: {
    gap: theme.spacing.sm,
  },
  todayEmptyText: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
  },
  logsList: {
    marginTop: theme.spacing.xxxs,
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
  logRowFirst: {
    borderTopWidth: 0,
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
  selectedDayEmptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  retroLogLink: {
    ...theme.typography.labelStrong,
    color: theme.colors.link,
  },
  weeklySummaryBanner: {
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radii.button,
    paddingVertical: theme.spacing.smd,
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  weeklySummaryText: {
    ...theme.typography.bodySmall,
    color: theme.colors.primarySoftForeground,
  },
  weeklySummaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  weeklySummaryLink: {
    ...theme.typography.labelStrong,
    color: theme.colors.link,
  },
  weeklySummaryDismiss: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
});
