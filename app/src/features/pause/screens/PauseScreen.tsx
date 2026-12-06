import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PetDrop } from '@/features/pet/components/PetDrop';
import {
  usePausePetMutation,
  useSubscriptionQuery,
  useUnpausePetMutation,
} from '@/features/subscription/hooks/usePremium';
import { usePetQuery } from '@/features/water-log/hooks/useWaterLog';
import { ApiError, mapErrorToTranslationKey } from '@/shared/api/client';
import { theme } from '@/shared/theme/tokens';
import { Button, Chip, NoticeBanner, ScreenHeader } from '@/shared/ui';

export interface PauseScreenProps {
  onBack?: () => void;
  onCompleted?: () => void;
  onRequirePremium?: () => void;
}

const PAUSE_DAY_OPTIONS = [1, 3, 7] as const;

/**
 * Screen 20 (Pausar o pet): faithful to Pause.html (RF-15).
 */
export function PauseScreen({ onBack, onCompleted, onRequirePremium }: PauseScreenProps) {
  const { t, i18n } = useTranslation();
  const petQuery = usePetQuery();
  const subQuery = useSubscriptionQuery();
  const pauseMutation = usePausePetMutation();
  const unpauseMutation = useUnpausePetMutation();

  const [selectedDays, setSelectedDays] = useState<1 | 3 | 7>(3);
  const [mountTimestamp] = useState<number>(() => Date.now());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const petName = petQuery.data?.name ?? 'Pingo';
  const petColor = petQuery.data?.color ?? 'blue';
  const isPaused = petQuery.data?.state === 'paused';

  const returnDate = new Date(mountTimestamp + selectedDays * 86_400_000).toLocaleDateString(
    i18n.language,
    { weekday: 'long', day: 'numeric', month: 'long' },
  );

  const handlePause = async () => {
    setErrorMessage(null);
    if (subQuery.data && !subQuery.data.is_premium) {
      onRequirePremium?.();
      return;
    }
    try {
      await pauseMutation.mutateAsync({ days: selectedDays });
      onCompleted?.();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PREMIUM_REQUIRED') {
        onRequirePremium?.();
        return;
      }
      setErrorMessage(t(mapErrorToTranslationKey(error)));
    }
  };

  const handleUnpause = async () => {
    setErrorMessage(null);
    try {
      await unpauseMutation.mutateAsync();
      onCompleted?.();
    } catch (error) {
      setErrorMessage(t(mapErrorToTranslationKey(error)));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title={t('premium.pause.title', { name: petName })}
        onBack={onBack}
        backLabel={t('common.back')}
        rightSlot={<Chip label={t('profile.premiumBadge')} variant="premium" />}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <PetDrop state="paused" color={petColor} name={petName} />
          <Text style={styles.description}>
            {t('premium.pause.description', { name: petName })}
          </Text>
        </View>

        {errorMessage ? (
          <NoticeBanner variant="error" message={errorMessage} testID="pause-error-banner" />
        ) : null}

        {isPaused ? (
          <Button
            label={t('premium.pause.resumeButton')}
            variant="primary"
            loading={unpauseMutation.isPending}
            onPress={() => {
              void handleUnpause();
            }}
            testID="pause-resume-button"
          />
        ) : (
          <>
            <Text style={styles.durationLabel}>{t('premium.pause.durationLabel')}</Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={t('premium.pause.durationLabel')}
              style={styles.optionsRow}
            >
              {PAUSE_DAY_OPTIONS.map((days) => {
                const selected = selectedDays === days;
                return (
                  <Pressable
                    key={days}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => setSelectedDays(days)}
                    style={[styles.optionBtn, selected ? styles.optionBtnSelected : undefined]}
                    testID={`pause-days-${days}`}
                  >
                    <Text
                      style={[styles.optionText, selected ? styles.optionTextSelected : undefined]}
                    >
                      {selected
                        ? `✓ ${t('premium.pause.daysOption', { count: days })}`
                        : t('premium.pause.daysOption', { count: days })}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.returnHint}>
              {t('premium.pause.returnHint', { date: returnDate })}
            </Text>

            <Button
              label={t('premium.pause.submitButton', { count: selectedDays })}
              variant="primary"
              loading={pauseMutation.isPending}
              onPress={() => {
                void handlePause();
              }}
              testID="pause-submit-button"
            />
          </>
        )}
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
    paddingBottom: theme.spacing.safeBottom,
    gap: theme.spacing.md,
  },
  hero: {
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  description: {
    ...theme.typography.body,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  durationLabel: {
    ...theme.typography.label,
    color: theme.colors.foreground,
    marginTop: theme.spacing.sm,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: theme.spacing.smd,
  },
  optionBtn: {
    flex: 1,
    flexBasis: 0,
    minHeight: theme.sizes.primaryButtonMinHeight,
    borderRadius: theme.radii.button,
    backgroundColor: theme.colors.surface,
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xs,
  },
  optionBtnSelected: {
    backgroundColor: theme.colors.primarySoft,
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.primary,
  },
  optionText: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  optionTextSelected: {
    color: theme.colors.primarySoftForeground,
  },
  returnHint: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
});
