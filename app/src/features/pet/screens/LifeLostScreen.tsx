import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { theme } from '@/shared/theme/tokens';
import { Button, Chip, NoticeBanner, SkeletonBlock } from '@/shared/ui';

import { HeartsBar } from '../components/HeartsBar';
import { CupActionIcon, PauseActionIcon } from '../components/PetActionIcons';
import { PetDrop } from '../components/PetDrop';
import {
  resolveDefaultContainer,
  useAckPetEventsMutation,
  usePetContainersQuery,
  usePetProfileQuery,
  useRecoveryLogCupMutation,
} from '../hooks/usePetRecovery';

export interface LifeLostScreenProps {
  onNavigateToHome?: () => void;
  onNavigateToPause?: () => void;
}

/**
 * Screen 12 (Perdeu uma vida): faithful to LifeLost.html with guilt-free recovery CTA, protected points chip, and event ack (RF-12).
 */
export function LifeLostScreen({ onNavigateToHome, onNavigateToPause }: LifeLostScreenProps) {
  const { t } = useTranslation();
  const petQuery = usePetProfileQuery();
  const containersQuery = usePetContainersQuery();
  const ackMutation = useAckPetEventsMutation();
  const logMutation = useRecoveryLogCupMutation();

  const [pauseNoticeVisible, setPauseNoticeVisible] = useState(false);
  const [actionError, setActionError] = useState<unknown | null>(null);
  const [lastAction, setLastAction] = useState<'log' | 'dismiss' | null>(null);

  const pet = petQuery.data;

  if (petQuery.isLoading && !pet) {
    return (
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
        <View style={styles.loadingContainer} testID="life-lost-loading-skeleton">
          <SkeletonBlock
            height={theme.sizes.mascotHeroSize}
            borderRadius={theme.radii.card}
            accessibilityLabel={t('common.loading')}
          />
          <SkeletonBlock height={theme.sizes.skeletonCardHeight} borderRadius={theme.radii.card} />
        </View>
      </SafeAreaView>
    );
  }

  if (petQuery.isError && !pet) {
    return (
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
        <View style={styles.errorContainer} testID="life-lost-load-error">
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

  const defaultContainer = resolveDefaultContainer(containersQuery.data?.items);
  const isBusy = logMutation.isPending || ackMutation.isPending;

  const handleLogCupNow = async () => {
    setActionError(null);
    setLastAction('log');
    try {
      await logMutation.mutateAsync({
        defaultContainer,
        ackBeforeLog: true,
      });
      onNavigateToHome?.();
    } catch (error) {
      setActionError(error);
    }
  };

  const handleGoHome = async () => {
    setActionError(null);
    setLastAction('dismiss');
    try {
      if (pet.pending_events.includes('life_lost')) {
        await ackMutation.mutateAsync(['life_lost']);
      }
      onNavigateToHome?.();
    } catch (error) {
      setActionError(error);
    }
  };

  const dropState = pet.state === 'sleepy' ? 'sleepy' : 'tired';
  const subtitleText =
    pet.lives === 1
      ? t('lifeLost.subtitleSingleLife')
      : t('lifeLost.subtitle', { lives: pet.lives });

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroContainer}>
          <PetDrop
            state={dropState}
            color={pet.color}
            name={pet.name}
            size={theme.sizes.mascotHeroSize}
            testID="life-lost-pet-drop"
          />

          <View style={styles.heartsWrapper}>
            <HeartsBar lives={pet.lives} maxLives={pet.max_lives} testID="life-lost-hearts" />
          </View>

          <Text accessibilityRole="header" style={styles.title} testID="life-lost-title">
            {t('lifeLost.title', { name: pet.name })}
          </Text>

          <Text style={styles.subtitle} testID="life-lost-subtitle">
            {subtitleText}
          </Text>

          <View style={styles.chipWrapper}>
            <Chip
              label={t('lifeLost.keptChip')}
              style={styles.neutralChip}
              testID="life-lost-protected-chip"
            />
          </View>
        </View>

        <View style={styles.actionsContainer}>
          {pauseNoticeVisible ? (
            <NoticeBanner
              variant="info"
              message={t('lifeLost.pauseNotice')}
              dismissLabel={t('common.understood')}
              onDismiss={() => setPauseNoticeVisible(false)}
              testID="life-lost-pause-notice"
            />
          ) : null}

          {actionError ? (
            <NoticeBanner
              variant={isNetworkError(actionError) ? 'warning' : 'error'}
              message={t(mapErrorToTranslationKey(actionError))}
              actionLabel={t('common.retry')}
              onAction={() => {
                if (lastAction === 'dismiss') {
                  void handleGoHome();
                } else {
                  void handleLogCupNow();
                }
              }}
              testID="life-lost-error-banner"
            />
          ) : null}

          <Button
            variant="primary"
            fullWidth
            label={t('lifeLost.logCupNow')}
            leftIcon={<CupActionIcon color={theme.colors.primaryForeground} />}
            loading={logMutation.isPending}
            disabled={isBusy}
            onPress={() => {
              void handleLogCupNow();
            }}
            testID="life-lost-log-cup-button"
          />

          <Button
            variant="secondary"
            fullWidth
            label={t('lifeLost.pauseCta')}
            leftIcon={<PauseActionIcon color={theme.colors.foreground} />}
            disabled={isBusy}
            onPress={() => {
              if (onNavigateToPause) {
                onNavigateToPause();
              } else {
                setPauseNoticeVisible(true);
              }
            }}
            testID="life-lost-pause-button"
          />

          <Button
            variant="ghost"
            fullWidth
            label={t('lifeLost.goHome')}
            loading={ackMutation.isPending && !logMutation.isPending}
            disabled={isBusy}
            onPress={() => {
              void handleGoHome();
            }}
            testID="life-lost-go-home-button"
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
  loadingContainer: {
    flex: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    gap: theme.spacing.lg,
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
    paddingBottom: theme.spacing.xxl,
    justifyContent: 'space-between',
    gap: theme.spacing.lg,
  },
  heroContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartsWrapper: {
    marginTop: theme.spacing.md,
  },
  title: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
    textAlign: 'center',
    marginTop: theme.spacing.mlg,
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
    marginTop: theme.spacing.sm,
  },
  chipWrapper: {
    marginTop: theme.spacing.mlg,
  },
  neutralChip: {
    backgroundColor: theme.colors.chipNeutralBg,
    borderColor: theme.colors.chipNeutralBg,
  },
  actionsContainer: {
    gap: theme.spacing.smd,
  },
});
