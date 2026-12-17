import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HeartsBar } from '@/features/pet/components/HeartsBar';
import { PetDrop } from '@/features/pet/components/PetDrop';
import { SharePetCardModal } from '@/features/pet/components/SharePetCardModal';
import type { PetVisualEvent } from '@/features/pet/types';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { SHARED_QUERY_KEYS } from '@/shared/api/queryKeys';
import type { ContainerKind, DrinkKind, PetResponse } from '@/shared/api/types';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
} from '@/shared/lib/haptics';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import {
  Button,
  Card,
  Chip,
  IconButton,
  NoticeBanner,
  ProgressBar,
  SkeletonBlock,
} from '@/shared/ui';

import { LogSheetModal, type LogSheetSubmitPayload } from '../components/LogSheetModal';
import { SafetyCapModal } from '../components/SafetyCapModal';
import {
  BottleIcon,
  CupIcon,
  PauseIcon,
  ShareIcon,
  StateCheckIcon,
} from '../components/WaterIcons';
import {
  useContainersQuery,
  useCreateWaterLogMutation,
  useDeleteWaterLogMutation,
  usePetQuery,
  useSyncPendingLogs,
  type LogWaterInput,
} from '../hooks/useWaterLog';
import { getPendingLogs } from '../lib/offlineQueue';
import {
  formatTimeHHmm,
  formatVolumeNumber,
  getGreetingTranslationKey,
} from '../utils/formatters';

export const UNDO_TOAST_DURATION_MS = 5000;

interface UndoToastState {
  id: string;
  volumeMl: number;
  container: ContainerKind;
  drink: DrinkKind;
  isToday: boolean;
  previousPet: PetResponse | null;
}

export interface HomeScreenProps {
  wokenUpFromFaint?: boolean;
  onNavigateToLifeLost?: () => void;
  onNavigateToFainted?: () => void;
  onNavigateToPause?: () => void;
}

/**
 * Screens 6 & 7 (Início & Depois de registrar): pet state from API, one-touch logging, 5s Undo, offline MMKV queue, and safety cap sheet.
 */
export function HomeScreen({
  wokenUpFromFaint = false,
  onNavigateToLifeLost,
  onNavigateToFainted,
  onNavigateToPause,
}: HomeScreenProps = {}) {
  const { t, i18n } = useTranslation();
  const { status, user, reactivationCanceled, dismissReactivationNotice } = useAuth();
  const queryClient = useQueryClient();

  const petQuery = usePetQuery();
  const containersQuery = useContainersQuery();
  const createWaterLog = useCreateWaterLogMutation();
  const deleteWaterLog = useDeleteWaterLogMutation();
  const { isSyncing, flushQueue, syncNow } = useSyncPendingLogs();
  const { data: wakeUpNoticeActive = false } = useQuery<boolean>({
    queryKey: SHARED_QUERY_KEYS.wakeUpNotice,
    queryFn: () => Boolean(queryClient.getQueryData<boolean>(SHARED_QUERY_KEYS.wakeUpNotice)),
    staleTime: Infinity,
  });

  const [logSheetVisible, setLogSheetVisible] = useState(false);
  const [shareCardVisible, setShareCardVisible] = useState(false);
  const [safetyCapPayload, setSafetyCapPayload] = useState<LogWaterInput | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const [recentAddedVolume, setRecentAddedVolume] = useState<number | null>(null);
  const [activeEvent, setActiveEvent] = useState<PetVisualEvent>(null);
  const [welcomeBannerVisible, setWelcomeBannerVisible] = useState(wokenUpFromFaint);
  const [pauseNoticeVisible, setPauseNoticeVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [petSpeechIndex, setPetSpeechIndex] = useState<number | null>(null);
  const [petBounceScale] = useState(() => new Animated.Value(1));
  const triggeredNavigationRef = useRef<'fainted' | 'life_lost' | null>(null);

  const showWelcomeBanner = welcomeBannerVisible || wakeUpNoticeActive;

  const petStateForTrigger = petQuery.data?.state;
  const hasLifeLostEvent = petQuery.data?.pending_events.includes('life_lost') ?? false;

  useEffect(() => {
    if (!petQuery.data) {
      return;
    }

    if (petStateForTrigger !== 'fainted' && !hasLifeLostEvent) {
      triggeredNavigationRef.current = null;
      return;
    }

    if (petStateForTrigger === 'fainted') {
      if (
        !showWelcomeBanner &&
        onNavigateToFainted &&
        triggeredNavigationRef.current !== 'fainted'
      ) {
        triggeredNavigationRef.current = 'fainted';
        onNavigateToFainted();
      }
      return;
    }

    if (
      hasLifeLostEvent &&
      onNavigateToLifeLost &&
      triggeredNavigationRef.current !== 'life_lost'
    ) {
      triggeredNavigationRef.current = 'life_lost';
      onNavigateToLifeLost();
    }
  }, [
    hasLifeLostEvent,
    onNavigateToFainted,
    onNavigateToLifeLost,
    petQuery.data,
    petStateForTrigger,
    showWelcomeBanner,
  ]);

  const handleSyncPending = useCallback(async () => {
    const result = await syncNow();
    if (result.droppedCount > 0 && result.lastError) {
      setErrorMessage(t('home.syncError'));
    }
  }, [syncNow, t]);

  useEffect(() => {
    if (status !== 'authenticated' || getPendingLogs().length === 0) {
      return;
    }
    let cancelled = false;
    void flushQueue().then((result) => {
      if (cancelled) {
        return;
      }
      if (result.droppedCount > 0 && result.lastError) {
        setErrorMessage(t('home.syncError'));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [flushQueue, status, t]);

  useEffect(() => {
    if (!undoToast) {
      return;
    }
    const timer = setTimeout(() => {
      setUndoToast(null);
      setRecentAddedVolume(null);
      setActiveEvent(null);
    }, UNDO_TOAST_DURATION_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [undoToast]);

  useEffect(() => {
    if (petSpeechIndex === null) {
      return;
    }
    const timer = setTimeout(() => {
      setPetSpeechIndex(null);
    }, 3500);
    return () => {
      clearTimeout(timer);
    };
  }, [petSpeechIndex]);

  const handlePetPress = () => {
    triggerSelectionHaptic();
    setPetSpeechIndex((prev) => (prev === null ? 0 : (prev + 1) % 4));
    Animated.sequence([
      Animated.timing(petBounceScale, {
        toValue: 0.93,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.spring(petBounceScale, {
        toValue: 1,
        friction: 4,
        tension: 140,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const executeWaterLog = async (input: LogWaterInput) => {
    setErrorMessage(null);
    try {
      const result = await createWaterLog.logWater(input);
      const serverEvents = result.serverResponse?.events ?? [];
      const isFirstLogToday =
        (input.isToday ?? true) && (result.previousPet?.today.logs ?? 0) === 0;
      const nextEvent: PetVisualEvent = serverEvents.includes('wake_up')
        ? 'wake_up'
        : serverEvents.includes('celebrate') || isFirstLogToday
          ? 'celebrate'
          : null;

      setActiveEvent(nextEvent);
      if (nextEvent === 'wake_up' || nextEvent === 'celebrate') {
        triggerSuccessHaptic();
      } else {
        triggerLightHaptic();
      }
      if (nextEvent === 'wake_up') {
        setWelcomeBannerVisible(true);
      }
      setRecentAddedVolume(input.isToday === false ? null : result.request.volume_ml);
      setUndoToast({
        id: result.request.id,
        volumeMl: result.request.volume_ml,
        container: result.request.container,
        drink: result.request.drink,
        isToday: input.isToday ?? true,
        previousPet: result.previousPet,
      });
    } catch (error) {
      setErrorMessage(t(mapErrorToTranslationKey(error)));
    }
  };

  const submitWithSafetyCapCheck = (input: LogWaterInput) => {
    const pet = petQuery.data;
    const isToday = input.isToday ?? true;

    if (
      pet &&
      isToday &&
      pet.today.total_ml + input.volume_ml > pet.today.safety_cap_ml
    ) {
      setSafetyCapPayload(input);
      return;
    }

    void executeWaterLog(input);
  };

  const handleQuickCupPress = () => {
    submitWithSafetyCapCheck({
      volume_ml: cupPreset.volume_ml,
      container: 'cup',
      drink: 'water',
      source: 'tap',
      isToday: true,
    });
  };

  const handleQuickBottlePress = () => {
    submitWithSafetyCapCheck({
      volume_ml: bottlePreset.volume_ml,
      container: 'bottle',
      drink: 'water',
      source: 'tap',
      isToday: true,
    });
  };

  const handleLogSheetSubmit = (payload: LogSheetSubmitPayload) => {
    setLogSheetVisible(false);
    submitWithSafetyCapCheck({
      volume_ml: payload.volume_ml,
      container: payload.container,
      drink: payload.drink,
      logged_at: payload.logged_at,
      source: 'tap',
      isToday: payload.isToday,
    });
  };

  const handleConfirmSafetyCap = () => {
    if (!safetyCapPayload) {
      return;
    }
    const payload = safetyCapPayload;
    setSafetyCapPayload(null);
    void executeWaterLog(payload);
  };

  const handleUndoPress = async () => {
    if (!undoToast) {
      return;
    }
    const toast = undoToast;
    setUndoToast(null);
    setRecentAddedVolume(null);
    setActiveEvent(null);
    setErrorMessage(null);

    try {
      await deleteWaterLog.mutateAsync({
        id: toast.id,
        volume_ml: toast.volumeMl,
        isToday: toast.isToday,
        previousPet: toast.previousPet,
      });
    } catch (error) {
      setErrorMessage(t(mapErrorToTranslationKey(error)));
    }
  };

  const containers = containersQuery.data?.items ?? [];
  const cupPreset = containers.find((item) => item.kind === 'cup') ?? {
    kind: 'cup' as const,
    volume_ml: 250,
    is_default: true,
  };
  const bottlePreset = containers.find((item) => item.kind === 'bottle') ?? {
    kind: 'bottle' as const,
    volume_ml: 500,
    is_default: false,
  };

  const pet = petQuery.data;

  if (petQuery.isLoading && !pet) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <View style={styles.loadingContainer} testID="home-loading-skeleton">
          <SkeletonBlock
            height={theme.sizes.inputMinHeight}
            borderRadius={theme.radii.button}
            accessibilityLabel={t('common.loading')}
          />
          <SkeletonBlock
            height={theme.sizes.mascotHeroSize}
            borderRadius={theme.radii.card}
          />
          <SkeletonBlock
            height={theme.sizes.skeletonCardHeight}
            borderRadius={theme.radii.card}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (petQuery.isError && !pet) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <View style={styles.errorContainer} testID="home-error-banner">
          <NoticeBanner
            variant={isNetworkError(petQuery.error) ? 'warning' : 'error'}
            message={t(mapErrorToTranslationKey(petQuery.error))}
            actionLabel={t('common.retry')}
            onAction={() => {
              void petQuery.refetch();
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (!pet) {
    return null;
  }

  const greetingWord = t(getGreetingTranslationKey());
  const firstName = user?.display_name?.trim().split(/\s+/)[0];
  const greetingText = firstName
    ? t('home.greetingWithName', { greeting: greetingWord, name: firstName })
    : greetingWord;

  const displayedEvent: PetVisualEvent =
    activeEvent ??
    (pet.pending_events.includes('wake_up')
      ? 'wake_up'
      : pet.pending_events.includes('celebrate')
        ? 'celebrate'
        : null);

  const headlineKey =
    displayedEvent === 'wake_up'
      ? 'home.headline.wake_up'
      : displayedEvent === 'celebrate'
        ? 'home.headline.celebrate'
        : (`home.headline.${pet.state}` as const);

  const livesCaption =
    pet.lives >= pet.max_lives
      ? t('home.livesCaptionMax', { lives: pet.lives, maxLives: pet.max_lives })
      : pet.today.logs === 0
        ? t('home.livesCaptionToday', { lives: pet.lives, maxLives: pet.max_lives })
        : t('home.livesCaptionCount', { lives: pet.lives, maxLives: pet.max_lives });

  const stateChipVariant =
    pet.state === 'happy' ? 'success' : pet.state === 'paused' ? 'primary' : 'warning';

  const stateChipIconColor =
    stateChipVariant === 'success'
      ? theme.colors.successForeground
      : stateChipVariant === 'primary'
        ? theme.colors.primarySoftForeground
        : theme.colors.warningForeground;

  const remainingToGoal = Math.max(0, pet.today.goal_ml - pet.today.total_ml);
  const lastLogTime = pet.today.last_log_at
    ? formatTimeHHmm(pet.today.last_log_at, i18n.language)
    : '';
  const todaySummaryText =
    pet.today.logs === 0
      ? t('home.todayEmptySummary')
      : pet.today.logs === 1
        ? t('home.todayLogsSummarySingle', { time: lastLogTime })
        : t('home.todayLogsSummary', { count: pet.today.logs, time: lastLogTime });

  const cupLabel = t('home.cupButton', {
    volume: formatVolumeNumber(cupPreset.volume_ml, i18n.language),
  });
  const bottleLabel = t('home.bottleButton', {
    volume: formatVolumeNumber(bottlePreset.volume_ml, i18n.language),
  });
  const isBottleDefault = bottlePreset.is_default && !cupPreset.is_default;

  const undoToastText = undoToast
    ? undoToast.drink !== 'water'
      ? t('home.toastDrinkLogged', {
          drink: t(`logSheet.drinks.${undoToast.drink}`),
          volume: formatVolumeNumber(undoToast.volumeMl, i18n.language),
        })
      : undoToast.container === 'bottle'
        ? t('home.toastBottleLogged', {
            volume: formatVolumeNumber(undoToast.volumeMl, i18n.language),
          })
        : undoToast.container === 'custom'
          ? t('home.toastCustomLogged', {
              volume: formatVolumeNumber(undoToast.volumeMl, i18n.language),
            })
          : t('home.toastCupLogged', {
              volume: formatVolumeNumber(undoToast.volumeMl, i18n.language),
            })
    : '';

  const pendingCount = createWaterLog.pendingCount;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTextGroup}>
            <Text style={styles.greeting}>{greetingText}</Text>
            <Text accessibilityRole="header" style={styles.headline} testID="home-pet-headline">
              {t(headlineKey, { name: pet.name })}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <IconButton
              accessibilityLabel={t('home.shareCardLabel')}
              icon={<ShareIcon />}
              onPress={() => setShareCardVisible(true)}
              testID="home-share-card-button"
            />
            <IconButton
              accessibilityLabel={t('home.pauseButtonLabel', { name: pet.name })}
              icon={<PauseIcon />}
              onPress={() => {
                if (onNavigateToPause) {
                  onNavigateToPause();
                } else {
                  setPauseNoticeVisible((prev) => !prev);
                }
              }}
              testID="home-pause-button"
            />
          </View>
        </View>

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

        {showWelcomeBanner ? (
          <NoticeBanner
            variant="success"
            message={t('home.welcomeBackNotice', { name: pet.name })}
            dismissLabel={t('common.understood')}
            onDismiss={() => {
              setWelcomeBannerVisible(false);
              queryClient.setQueryData(SHARED_QUERY_KEYS.wakeUpNotice, false);
            }}
            testID="home-welcome-back-banner"
          />
        ) : null}

        {pet.state === 'paused' && pet.pause_until ? (
          <NoticeBanner
            variant="info"
            message={t('home.pausedUntilBanner', {
              name: pet.name,
              date: pet.pause_until.split('-').reverse().slice(0, 2).join('/'),
            })}
            actionLabel={onNavigateToPause ? t('home.managePause') : undefined}
            onAction={onNavigateToPause}
            testID="home-paused-until-banner"
          />
        ) : null}

        {pauseNoticeVisible ? (
          <NoticeBanner
            variant="info"
            message={t('home.pauseUpcomingNotice')}
            dismissLabel={t('common.understood')}
            onDismiss={() => setPauseNoticeVisible(false)}
            testID="home-pause-notice"
          />
        ) : null}

        {pendingCount > 0 ? (
          <NoticeBanner
            variant="warning"
            message={
              pendingCount === 1
                ? t('home.pendingQueue', { count: pendingCount })
                : t('home.pendingQueuePlural', { count: pendingCount })
            }
            actionLabel={t('common.retry')}
            actionDisabled={isSyncing}
            onAction={() => {
              void handleSyncPending();
            }}
            testID="home-offline-banner"
          />
        ) : null}

        {errorMessage ? (
          <NoticeBanner
            variant="error"
            message={errorMessage}
            dismissLabel={t('common.understood')}
            onDismiss={() => setErrorMessage(null)}
            testID="home-mutation-error"
          />
        ) : null}

        <Card radius="default" padding="lg" style={styles.petCard} testID="home-pet-card">
          {recentAddedVolume !== null ? (
            <View style={styles.addedBadgeSlot}>
              <Chip
                label={t('home.badgeAdded', {
                  volume: formatVolumeNumber(recentAddedVolume, i18n.language),
                })}
                variant="primary"
                testID="home-added-badge"
              />
            </View>
          ) : null}

          {petSpeechIndex !== null ? (
            <View style={styles.petSpeechBubble} testID="home-pet-speech-bubble">
              <Text style={styles.petSpeechText}>
                {t(`home.petTalks.${petSpeechIndex}`, { name: pet.name })}
              </Text>
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.tapPetLabel', { name: pet.name })}
            onPress={handlePetPress}
            testID="home-pet-touchable"
          >
            <Animated.View style={{ transform: [{ scale: petBounceScale }] }}>
              <PetDrop
                state={pet.state}
                color={pet.color}
                name={pet.name}
                scene={pet.scene}
                accessory={pet.accessory}
                event={displayedEvent}
                size={theme.sizes.petDefaultSize}
              />
            </Animated.View>
          </Pressable>

          <HeartsBar lives={pet.lives} maxLives={pet.max_lives} />

          <Text style={styles.livesCaption}>{livesCaption}</Text>

          <View style={styles.chipsRow}>
            <Chip
              label={t(`pet.stateChip.${pet.state}`)}
              variant={stateChipVariant}
              icon={<StateCheckIcon color={stateChipIconColor} />}
              testID="home-state-chip"
            />
            {recentAddedVolume !== null ? (
              <Chip
                label={
                  remainingToGoal > 0
                    ? t('home.goalRemainingChip', {
                        remaining: formatVolumeNumber(remainingToGoal, i18n.language),
                      })
                    : t('home.goalCompletedChip')
                }
                variant={remainingToGoal > 0 ? 'premium' : 'success'}
                testID="home-goal-chip"
              />
            ) : (
              <Chip
                label={
                  pet.streak === 1
                    ? t('home.streakSingleDay')
                    : t('home.streakDays', { count: pet.streak })
                }
                variant="default"
                style={styles.streakChip}
                testID="home-streak-chip"
              />
            )}
          </View>
        </Card>

        <Card radius="default" padding="lg" style={styles.todayCard} testID="home-today-card">
          <View style={styles.todayHeaderRow}>
            <Text style={styles.todayTitle}>{t('home.todayTitle')}</Text>
            <Text style={styles.todaySummary}>{todaySummaryText}</Text>
          </View>

          <View style={styles.volumeRow}>
            <Text style={styles.todayVolume} testID="home-today-total">
              {formatVolumeNumber(pet.today.total_ml, i18n.language)} ml
            </Text>
            <Text style={styles.todayGoal}>
              {t('home.volumeGoal', {
                goal: formatVolumeNumber(pet.today.goal_ml, i18n.language),
              })}
            </Text>
          </View>

          {pet.today.logs === 0 ? (
            <Text style={styles.firstDayHint}>
              {t('home.firstDayHint', { name: pet.name })}
            </Text>
          ) : null}

          <ProgressBar
            value={pet.today.total_ml}
            max={pet.today.goal_ml}
            accessibilityLabel={t('home.progressLabel')}
            testID="home-today-progress"
          />
        </Card>

        {undoToast ? (
          <View
            accessibilityLiveRegion="polite"
            style={styles.undoToast}
            testID="home-undo-toast"
          >
            <Text style={styles.undoToastText}>{undoToastText}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.undo')}
              onPress={() => {
                void handleUndoPress();
              }}
              testID="home-undo-button"
              style={({ pressed }) => [
                styles.undoButton,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={styles.undoButtonText}>{t('home.undo')}</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.logButtonsRow}>
          <Button
            variant={isBottleDefault ? 'secondary' : 'primary'}
            accessibilityLabel={cupLabel}
            onPress={handleQuickCupPress}
            style={styles.logButton}
            testID="home-log-cup"
          >
            <View style={styles.logButtonContent}>
              <CupIcon
                color={
                  isBottleDefault ? theme.colors.foreground : theme.colors.primaryForeground
                }
              />
              <Text
                style={[
                  styles.logButtonLabel,
                  {
                    color: isBottleDefault
                      ? theme.colors.foreground
                      : theme.colors.primaryForeground,
                  },
                ]}
              >
                {cupLabel}
              </Text>
            </View>
          </Button>

          <Button
            variant={isBottleDefault ? 'primary' : 'secondary'}
            accessibilityLabel={bottleLabel}
            onPress={handleQuickBottlePress}
            style={styles.logButton}
            testID="home-log-bottle"
          >
            <View style={styles.logButtonContent}>
              <BottleIcon
                color={
                  isBottleDefault ? theme.colors.primaryForeground : theme.colors.foreground
                }
              />
              <Text
                style={[
                  styles.logButtonLabel,
                  {
                    color: isBottleDefault
                      ? theme.colors.primaryForeground
                      : theme.colors.foreground,
                  },
                ]}
              >
                {bottleLabel}
              </Text>
            </View>
          </Button>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.otherAmountLink')}
          onPress={() => setLogSheetVisible(true)}
          testID="home-other-amount"
          style={({ pressed }) => [
            styles.otherAmountButton,
            pressed && { backgroundColor: theme.colors.primarySoft },
          ]}
        >
          <Text style={styles.otherAmountText}>{t('home.otherAmountLink')}</Text>
        </Pressable>
      </ScrollView>

      <LogSheetModal
        visible={logSheetVisible}
        defaultVolumeMl={cupPreset.volume_ml}
        onClose={() => setLogSheetVisible(false)}
        onSubmit={handleLogSheetSubmit}
      />

      <SafetyCapModal
        visible={safetyCapPayload !== null}
        petName={pet.name}
        petColor={pet.color}
        petState={pet.state}
        totalMl={pet.today.total_ml}
        safetyCapMl={pet.today.safety_cap_ml}
        onDismiss={() => setSafetyCapPayload(null)}
        onConfirmAnyway={handleConfirmSafetyCap}
      />

      <SharePetCardModal
        visible={shareCardVisible}
        petName={pet.name}
        petColor={pet.color}
        petState={pet.state}
        petScene={pet.scene}
        petAccessory={pet.accessory}
        lives={pet.lives}
        maxLives={pet.max_lives}
        streak={pet.streak}
        onClose={() => setShareCardVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  loadingContainer: {
    flex: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.screenHorizontal,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  headerTextGroup: {
    flex: 1,
    gap: theme.spacing.xxxs,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  greeting: {
    ...theme.typography.label,
    color: theme.colors.mutedForeground,
  },
  headline: {
    ...theme.typography.homeHeadline,
    color: theme.colors.foreground,
  },
  petCard: {
    alignItems: 'center',
    paddingTop: theme.spacing.smd,
    paddingBottom: theme.spacing.mlg,
    gap: theme.spacing.xs,
    position: 'relative',
  },
  addedBadgeSlot: {
    position: 'absolute',
    top: theme.spacing.lg,
    right: theme.spacing.lg,
    zIndex: 1,
  },
  livesCaption: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xxs,
  },
  streakChip: {
    backgroundColor: theme.colors.chipNeutralBg,
    borderColor: theme.colors.chipNeutralBg,
  },
  todayCard: {
    gap: theme.spacing.sm,
  },
  todayHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.xs,
  },
  todayTitle: {
    ...theme.typography.rowTitle,
    color: theme.colors.foreground,
  },
  todaySummary: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  volumeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: theme.spacing.xs,
  },
  todayVolume: {
    ...theme.typography.todayVolume,
    color: theme.colors.foreground,
  },
  todayGoal: {
    ...theme.typography.rowTitle,
    color: theme.colors.mutedForeground,
  },
  firstDayHint: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
  },
  undoToast: {
    minHeight: theme.sizes.primaryButtonMinHeight,
    borderRadius: theme.radii.button,
    backgroundColor: theme.colors.toastBackground,
    paddingLeft: theme.spacing.lg,
    paddingRight: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  undoToastText: {
    ...theme.typography.rowTitle,
    color: theme.colors.toastForeground,
    flex: 1,
    flexShrink: 1,
  },
  undoButton: {
    minHeight: theme.sizes.minTouchTarget,
    paddingHorizontal: theme.spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.radii.input,
  },
  undoButtonText: {
    ...theme.typography.button,
    color: theme.colors.toastAction,
  },
  logButtonsRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginTop: theme.spacing.xs,
  },
  logButton: {
    flex: 1,
    flexBasis: 0,
    minHeight: theme.sizes.logButtonMinHeight,
  },
  logButtonContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xxs,
  },
  logButtonLabel: {
    ...theme.typography.button,
    textAlign: 'center',
    flexShrink: 1,
  },
  otherAmountButton: {
    minHeight: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.input,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  otherAmountText: {
    ...theme.typography.rowTitle,
    color: theme.colors.link,
    width: '100%',
    textAlign: 'center',
    includeFontPadding: false,
  },
  petSpeechBubble: {
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radii.button,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    maxWidth: '88%',
  },
  petSpeechText: {
    ...theme.typography.caption,
    color: theme.colors.primarySoftForeground,
    textAlign: 'center',
  },
});
