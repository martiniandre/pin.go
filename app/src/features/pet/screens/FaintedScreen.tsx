import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, NoticeBanner, SkeletonBlock } from '@/shared/ui';

import { HeartsBar } from '../components/HeartsBar';
import { CheckActionIcon, CupActionIcon } from '../components/PetActionIcons';
import { PetDrop } from '../components/PetDrop';
import {
  resolveDefaultContainer,
  usePetContainersQuery,
  usePetProfileQuery,
  useRecoveryLogCupMutation,
} from '../hooks/usePetRecovery';

export interface FaintedScreenProps {
  onNavigateToHome?: () => void;
}

function formatPoints(points: number, language: string): string {
  try {
    return new Intl.NumberFormat(language).format(Math.round(points));
  } catch {
    return String(Math.round(points));
  }
}

/**
 * Screen 13 (Pet desmaiado): faithful to Fainted.html showing zero lives, preserved points/history, and one-tap wake-up log (RF-13).
 */
export function FaintedScreen({ onNavigateToHome }: FaintedScreenProps) {
  const { t, i18n } = useTranslation();
  const petQuery = usePetProfileQuery();
  const containersQuery = usePetContainersQuery();
  const wakeMutation = useRecoveryLogCupMutation();

  const [actionError, setActionError] = useState<unknown | null>(null);

  const pet = petQuery.data;

  if (petQuery.isLoading && !pet) {
    return (
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
        <View style={styles.loadingContainer} testID="fainted-loading-skeleton">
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
        <View style={styles.errorContainer} testID="fainted-load-error">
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
  const formattedPoints = formatPoints(pet.points, i18n.language);

  const handleWakeUpPress = async () => {
    setActionError(null);
    try {
      await wakeMutation.mutateAsync({
        defaultContainer,
        ackBeforeLog: pet.pending_events.includes('life_lost'),
        ackAfterIfPresent: true,
        setWakeUpNotice: true,
      });
      onNavigateToHome?.();
    } catch (error) {
      setActionError(error);
    }
  };

  const keptItems = [
    t('fainted.keptPoints', { points: formattedPoints }),
    t('fainted.keptHistory'),
    t('fainted.streakReset'),
  ];

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroContainer}>
          <PetDrop
            state="fainted"
            color={pet.color}
            name={pet.name}
            size={theme.sizes.mascotHeroSize}
            testID="fainted-pet-drop"
          />

          <View style={styles.heartsWrapper}>
            <HeartsBar lives={0} maxLives={pet.max_lives} testID="fainted-hearts" />
          </View>

          <Text accessibilityRole="header" style={styles.title} testID="fainted-title">
            {t('fainted.title', { name: pet.name })}
          </Text>

          <Text style={styles.subtitle} testID="fainted-subtitle">
            {t('fainted.subtitle')}
          </Text>

          <Card radius="sm" padding="md" style={styles.summaryCard} testID="fainted-summary-card">
            {keptItems.map((label, index) => (
              <View key={index} style={styles.summaryRow}>
                <CheckActionIcon color={theme.colors.successForeground} />
                <Text style={styles.summaryRowText}>{label}</Text>
              </View>
            ))}
          </Card>
        </View>

        <View style={styles.actionsContainer}>
          {actionError ? (
            <NoticeBanner
              variant={isNetworkError(actionError) ? 'warning' : 'error'}
              message={t(mapErrorToTranslationKey(actionError))}
              actionLabel={t('common.retry')}
              onAction={() => {
                void handleWakeUpPress();
              }}
              testID="fainted-error-banner"
            />
          ) : null}

          <Button
            variant="primary"
            fullWidth
            label={t('fainted.wakeCta')}
            leftIcon={<CupActionIcon color={theme.colors.primaryForeground} />}
            loading={wakeMutation.isPending}
            disabled={wakeMutation.isPending}
            onPress={() => {
              void handleWakeUpPress();
            }}
            testID="fainted-wake-button"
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
    marginTop: theme.spacing.sm,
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
  summaryCard: {
    width: '100%',
    marginTop: theme.spacing.xl,
    paddingVertical: theme.spacing.mlg,
    paddingHorizontal: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.smd,
  },
  summaryRowText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.foreground,
    flex: 1,
  },
  actionsContainer: {
    gap: theme.spacing.smd,
  },
});
