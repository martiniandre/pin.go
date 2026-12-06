import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PetDrop } from '@/features/pet/components/PetDrop';
import { usePetQuery } from '@/features/water-log/hooks/useWaterLog';
import { ApiError, mapErrorToTranslationKey } from '@/shared/api/client';
import type { PetAccessory, PetScene } from '@/shared/api/types';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, Chip, NoticeBanner, ScreenHeader } from '@/shared/ui';

import { useSubscriptionQuery, useUpdatePetCosmeticsMutation } from '../hooks/usePremium';

export interface CosmeticsScreenProps {
  onBack?: () => void;
  onRequirePremium?: () => void;
}

const SCENE_OPTIONS: readonly PetScene[] = ['default', 'beach', 'forest', 'night'];
const ACCESSORY_OPTIONS: readonly PetAccessory[] = ['none', 'sunglasses', 'hat', 'scarf'];

/**
 * Pet cosmetics selector (RF-16): purely aesthetic scenes and accessories, Premium only.
 */
export function CosmeticsScreen({ onBack, onRequirePremium }: CosmeticsScreenProps) {
  const { t } = useTranslation();
  const petQuery = usePetQuery();
  const subQuery = useSubscriptionQuery();
  const updateCosmetics = useUpdatePetCosmeticsMutation();

  const [selectedScene, setSelectedScene] = useState<PetScene | null>(null);
  const [selectedAccessory, setSelectedAccessory] = useState<PetAccessory | null>(null);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  );

  const petName = petQuery.data?.name ?? 'Pingo';
  const petColor = petQuery.data?.color ?? 'blue';
  const petState = petQuery.data?.state ?? 'happy';
  const activeScene: PetScene = selectedScene ?? petQuery.data?.scene ?? 'default';
  const activeAccessory: PetAccessory = selectedAccessory ?? petQuery.data?.accessory ?? 'none';

  const handleSave = async () => {
    setFeedback(null);
    if (subQuery.data && !subQuery.data.is_premium) {
      onRequirePremium?.();
      return;
    }
    try {
      await updateCosmetics.mutateAsync({
        scene: activeScene,
        accessory: activeAccessory,
      });
      setFeedback({ variant: 'success', message: t('premium.cosmetics.savedNotice') });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PREMIUM_REQUIRED') {
        onRequirePremium?.();
        return;
      }
      setFeedback({ variant: 'error', message: t(mapErrorToTranslationKey(error)) });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title={t('premium.cosmetics.title', { name: petName })}
        onBack={onBack}
        backLabel={t('common.back')}
        rightSlot={<Chip label={t('profile.premiumBadge')} variant="premium" />}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Card radius="default" padding="lg" style={styles.previewCard} testID="cosmetics-preview">
          <PetDrop
            state={petState}
            color={petColor}
            name={petName}
            scene={activeScene}
            accessory={activeAccessory}
            size={theme.sizes.mascotHeroSize}
          />
          <Text style={styles.aestheticHint}>{t('premium.cosmetics.aestheticHint')}</Text>
        </Card>

        {feedback ? (
          <NoticeBanner
            variant={feedback.variant}
            message={feedback.message}
            dismissLabel={t('common.understood')}
            onDismiss={() => setFeedback(null)}
            testID="cosmetics-feedback-banner"
          />
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{t('premium.cosmetics.sceneLabel')}</Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('premium.cosmetics.sceneLabel')}
            style={styles.grid}
          >
            {SCENE_OPTIONS.map((scene) => {
              const selected = activeScene === scene;
              return (
                <Pressable
                  key={scene}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setSelectedScene(scene)}
                  style={[styles.optionCard, selected ? styles.optionCardSelected : undefined]}
                  testID={`cosmetics-scene-${scene}`}
                >
                  <Text
                    style={[styles.optionText, selected ? styles.optionTextSelected : undefined]}
                  >
                    {selected
                      ? `✓ ${t(`premium.cosmetics.scenes.${scene}`)}`
                      : t(`premium.cosmetics.scenes.${scene}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{t('premium.cosmetics.accessoryLabel')}</Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('premium.cosmetics.accessoryLabel')}
            style={styles.grid}
          >
            {ACCESSORY_OPTIONS.map((accessory) => {
              const selected = activeAccessory === accessory;
              return (
                <Pressable
                  key={accessory}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setSelectedAccessory(accessory)}
                  style={[styles.optionCard, selected ? styles.optionCardSelected : undefined]}
                  testID={`cosmetics-accessory-${accessory}`}
                >
                  <Text
                    style={[styles.optionText, selected ? styles.optionTextSelected : undefined]}
                  >
                    {selected
                      ? `✓ ${t(`premium.cosmetics.accessories.${accessory}`)}`
                      : t(`premium.cosmetics.accessories.${accessory}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Button
          label={t('premium.cosmetics.saveButton')}
          variant="primary"
          loading={updateCosmetics.isPending}
          onPress={() => {
            void handleSave();
          }}
          testID="cosmetics-save-button"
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
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingBottom: theme.spacing.safeBottom,
    gap: theme.spacing.lg,
  },
  previewCard: {
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  aestheticHint: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  section: {
    gap: theme.spacing.sm,
  },
  sectionLabel: {
    ...theme.typography.label,
    color: theme.colors.foreground,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.smd,
  },
  optionCard: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: theme.sizes.inputMinHeight,
    borderRadius: theme.radii.button,
    backgroundColor: theme.colors.surface,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  optionCardSelected: {
    backgroundColor: theme.colors.primarySoft,
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.primary,
  },
  optionText: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  optionTextSelected: {
    color: theme.colors.primarySoftForeground,
  },
});
