import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import {
  useContainersQuery,
  useGoalQuery,
  usePetQuery,
  useUpdateGoalMutation,
} from '@/features/water-log/hooks/useWaterLog';
import { formatVolumeNumber } from '@/features/water-log/utils/formatters';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, IconButton, NoticeBanner } from '@/shared/ui';

export interface GoalScreenProps {
  onNavigateToHome?: () => void;
}

const GOAL_STEP_ML = 250;
const DEFAULT_GOAL_ML = 2000;
const DEFAULT_MIN_GOAL_ML = 500;
const DEFAULT_SAFETY_CAP_ML = 4000;

function MinusIcon({ color = theme.colors.foreground }: { color?: string }) {
  return (
    <Svg width={theme.sizes.iconTab} height={theme.sizes.iconTab} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12h14"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function PlusIcon({ color = theme.colors.foreground }: { color?: string }) {
  return (
    <Svg width={theme.sizes.iconTab} height={theme.sizes.iconTab} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 5v14M5 12h14"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function CupOutlineIcon() {
  return (
    <Svg width={theme.sizes.iconTab} height={theme.sizes.iconTab} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 4h12l-1.5 16a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1z"
        stroke={theme.colors.foreground}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M6.5 9h11"
        stroke={theme.colors.foreground}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function BottleOutlineIcon() {
  return (
    <Svg width={theme.sizes.iconTab} height={theme.sizes.iconTab} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z"
        stroke={theme.colors.foreground}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8 12h8"
        stroke={theme.colors.foreground}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function WarningInfoIcon() {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Circle
        cx="12"
        cy="12"
        r="9"
        stroke={theme.colors.warningForeground}
        strokeWidth={theme.sizes.borderWidthSelected}
      />
      <Path
        d="M12 11v5M12 8h.01"
        stroke={theme.colors.warningForeground}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Screen 4 (Meta do dia): faithful to Goal.html with 500 ml min, 4.000 ml safety cap, containers preview, and mandatory medical notice (RF-21, RF-30, RF-31, RF-32).
 */
export function GoalScreen({ onNavigateToHome }: GoalScreenProps) {
  const { t, i18n } = useTranslation();
  const petQuery = usePetQuery();
  const goalQuery = useGoalQuery();
  const containersQuery = useContainersQuery();
  const updateGoal = useUpdateGoalMutation();

  const [goalOverride, setGoalOverride] = useState<number | null>(null);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    isOffline: boolean;
  } | null>(null);

  const minGoalMl = goalQuery.data?.min_goal_ml ?? DEFAULT_MIN_GOAL_ML;
  const safetyCapMl = goalQuery.data?.safety_cap_ml ?? DEFAULT_SAFETY_CAP_ML;
  const rawGoalMl = goalOverride ?? goalQuery.data?.goal_ml ?? DEFAULT_GOAL_ML;
  const goalMl = Math.max(minGoalMl, Math.min(safetyCapMl, rawGoalMl));

  const petName = petQuery.data?.name ?? t('onboarding.petName.defaultName');

  const containers = containersQuery.data?.items ?? [];
  const cupVolumeMl = containers.find((item) => item.kind === 'cup')?.volume_ml ?? 250;
  const bottleVolumeMl = containers.find((item) => item.kind === 'bottle')?.volume_ml ?? 500;

  const isAtMin = goalMl <= minGoalMl;
  const isAtCap = goalMl >= safetyCapMl;

  const handleStep = (delta: number) => {
    setErrorBanner(null);
    setGoalOverride(Math.max(minGoalMl, Math.min(safetyCapMl, goalMl + delta)));
  };

  const handleContinue = async () => {
    if (updateGoal.isPending) {
      return;
    }

    setErrorBanner(null);
    try {
      await updateGoal.mutateAsync({ goal_ml: goalMl });
      onNavigateToHome?.();
    } catch (error) {
      setErrorBanner({
        message: t(mapErrorToTranslationKey(error)),
        isOffline: isNetworkError(error),
      });
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.step}>{t('onboarding.goal.step')}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {t('onboarding.goal.title')}
          </Text>
          <Text style={styles.subtitle}>
            {t('onboarding.goal.subtitle', { name: petName })}
          </Text>
        </View>

        <Card radius="default" padding="xl" style={styles.stepperCard}>
          <View style={styles.stepperRow}>
            <IconButton
              accessibilityLabel={t('onboarding.goal.decreaseLabel')}
              icon={
                <MinusIcon
                  color={
                    isAtMin || updateGoal.isPending
                      ? theme.colors.disabledForeground
                      : theme.colors.foreground
                  }
                />
              }
              disabled={isAtMin || updateGoal.isPending}
              onPress={() => handleStep(-GOAL_STEP_ML)}
              style={styles.stepperButton}
              testID="goal-decrease-button"
            />

            <View style={styles.goalValueBlock}>
              <Text accessibilityLiveRegion="polite" style={styles.goalValue} testID="goal-value-text">
                {formatVolumeNumber(goalMl, i18n.language)} ml
              </Text>
              <Text style={styles.goalPerDay}>{t('onboarding.goal.perDay')}</Text>
            </View>

            <IconButton
              accessibilityLabel={t('onboarding.goal.increaseLabel')}
              icon={
                <PlusIcon
                  color={
                    isAtCap || updateGoal.isPending
                      ? theme.colors.disabledForeground
                      : theme.colors.foreground
                  }
                />
              }
              disabled={isAtCap || updateGoal.isPending}
              onPress={() => handleStep(GOAL_STEP_ML)}
              style={styles.stepperButton}
              testID="goal-increase-button"
            />
          </View>

          {isAtMin ? (
            <Text style={styles.limitNotice} testID="goal-min-notice">
              {t('onboarding.goal.minReachedNotice', {
                min: formatVolumeNumber(minGoalMl, i18n.language),
              })}
            </Text>
          ) : null}

          {isAtCap ? (
            <Text style={styles.limitNotice} testID="goal-cap-notice">
              {t('onboarding.goal.capReachedNotice', {
                cap: formatVolumeNumber(safetyCapMl, i18n.language),
              })}
            </Text>
          ) : null}
        </Card>

        <View style={styles.containersSection}>
          <Text style={styles.sectionLabel}>{t('onboarding.goal.containersLabel')}</Text>
          <View style={styles.containersRow}>
            <Card radius="sm" padding="md" style={styles.containerCard}>
              <CupOutlineIcon />
              <View style={styles.containerInfo}>
                <Text style={styles.containerTitle}>{t('onboarding.goal.cupLabel')}</Text>
                <Text style={styles.containerVolume}>
                  {formatVolumeNumber(cupVolumeMl, i18n.language)} ml
                </Text>
              </View>
            </Card>

            <Card radius="sm" padding="md" style={styles.containerCard}>
              <BottleOutlineIcon />
              <View style={styles.containerInfo}>
                <Text style={styles.containerTitle}>{t('onboarding.goal.bottleLabel')}</Text>
                <Text style={styles.containerVolume}>
                  {formatVolumeNumber(bottleVolumeMl, i18n.language)} ml
                </Text>
              </View>
            </Card>
          </View>
          <Text style={styles.containersHint}>{t('onboarding.goal.containersHint')}</Text>
        </View>

        <NoticeBanner
          variant="warning"
          icon={<WarningInfoIcon />}
          message={t('onboarding.goal.healthBanner')}
          testID="goal-health-banner"
        />

        {errorBanner ? (
          <NoticeBanner
            variant={errorBanner.isOffline ? 'warning' : 'error'}
            message={errorBanner.message}
            actionLabel={t('common.retry')}
            onAction={() => {
              void handleContinue();
            }}
            actionDisabled={updateGoal.isPending}
            testID="goal-error-banner"
          />
        ) : null}

        <View style={styles.spacer} />

        <Button
          label={t('common.continue')}
          variant="primary"
          fullWidth
          loading={updateGoal.isPending}
          onPress={() => {
            void handleContinue();
          }}
          testID="goal-continue-button"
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
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.lg,
  },
  headerBlock: {
    gap: theme.spacing.xs,
  },
  step: {
    ...theme.typography.step,
    color: theme.colors.mutedForeground,
  },
  title: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
    marginTop: theme.spacing.xxxs,
  },
  stepperCard: {
    gap: theme.spacing.sm,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  stepperButton: {
    width: theme.sizes.stepperButtonSize,
    height: theme.sizes.stepperButtonSize,
    borderRadius: theme.radii.stepperButton,
  },
  goalValueBlock: {
    flex: 1,
    alignItems: 'center',
  },
  goalValue: {
    ...theme.typography.goalValue,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  goalPerDay: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  limitNotice: {
    ...theme.typography.caption,
    color: theme.colors.warningForeground,
    backgroundColor: theme.colors.warningSoft,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.input,
    textAlign: 'center',
  },
  containersSection: {
    gap: theme.spacing.sm,
  },
  sectionLabel: {
    ...theme.typography.labelStrong,
    color: theme.colors.foreground,
  },
  containersRow: {
    flexDirection: 'row',
    gap: theme.spacing.smd,
  },
  containerCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.smd,
    borderRadius: theme.radii.button,
  },
  containerInfo: {
    flex: 1,
    gap: theme.spacing.xxxs,
  },
  containerTitle: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  containerVolume: {
    ...theme.typography.label,
    color: theme.colors.mutedForeground,
  },
  containersHint: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  spacer: {
    flex: 1,
  },
});
