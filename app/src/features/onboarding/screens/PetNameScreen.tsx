import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { PetDrop } from '@/features/pet/components/PetDrop';
import { PET_COLORS, type PetColor } from '@/features/pet/types';
import { usePetQuery, useUpdatePetMutation } from '@/features/water-log/hooks/useWaterLog';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { theme } from '@/shared/theme/tokens';
import { Button, Chip, NoticeBanner, TextField } from '@/shared/ui';

export interface PetNameScreenProps {
  onNavigateToGoal?: () => void;
}

const MAX_PET_NAME_LENGTH = 20;

function SwatchCheckIcon() {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12l5 5 9-10"
        stroke={theme.colors.petStroke}
        strokeWidth={theme.sizes.iconCheckStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Screen 3 (Dê um nome): faithful to PetName.html with 20-char limit, 4 suggestions, and accessible color swatches (RF-10).
 */
export function PetNameScreen({ onNavigateToGoal }: PetNameScreenProps) {
  const { t } = useTranslation();
  const petQuery = usePetQuery();
  const updatePet = useUpdatePetMutation();

  const initialName =
    petQuery.data && !petQuery.data.needs_setup ? petQuery.data.name : '';
  const initialColor: PetColor = petQuery.data?.color ?? 'blue';

  const [nameInput, setNameInput] = useState<string | null>(null);
  const [selectedColorOverride, setSelectedColorOverride] = useState<PetColor | null>(null);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    isOffline: boolean;
  } | null>(null);

  const name = nameInput ?? initialName;
  const selectedColor = selectedColorOverride ?? initialColor;
  const trimmedName = name.trim();
  const isReady = trimmedName.length > 0 && trimmedName.length <= MAX_PET_NAME_LENGTH;

  const suggestionsRaw = t('onboarding.petName.suggestions', { returnObjects: true });
  const suggestions = Array.isArray(suggestionsRaw)
    ? suggestionsRaw.filter((item): item is string => typeof item === 'string')
    : ['Pingo', 'Bolha', 'Orvalho', 'Chuvisco'];

  const handleNameChange = (text: string) => {
    setNameInput(text.slice(0, MAX_PET_NAME_LENGTH));
    if (errorBanner) {
      setErrorBanner(null);
    }
  };

  const handleContinue = async () => {
    if (!isReady || updatePet.isPending) {
      return;
    }

    setErrorBanner(null);
    try {
      await updatePet.mutateAsync({
        name: trimmedName,
        color: selectedColor,
      });
      onNavigateToGoal?.();
    } catch (error) {
      setErrorBanner({
        message: t(mapErrorToTranslationKey(error)),
        isOffline: isNetworkError(error),
      });
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerBlock}>
            <Text style={styles.step}>{t('onboarding.petName.step')}</Text>
            <Text accessibilityRole="header" style={styles.title}>
              {t('onboarding.petName.title')}
            </Text>
          </View>

          <View style={styles.petPreview}>
            <PetDrop
              state="happy"
              color={selectedColor}
              name={trimmedName || t('onboarding.petName.defaultName')}
              size={theme.sizes.petSetupSize}
            />
          </View>

          <View style={styles.fieldBlock}>
            <TextField
              label={t('onboarding.petName.nameLabel')}
              placeholder={t('onboarding.petName.namePlaceholder')}
              value={name}
              onChangeText={handleNameChange}
              editable={!updatePet.isPending}
              maxLength={MAX_PET_NAME_LENGTH}
              autoCapitalize="words"
              returnKeyType="done"
              testID="pet-name-input"
            />
            <Text style={styles.counter} testID="pet-name-counter">
              {t('onboarding.petName.counter', {
                count: name.length,
                max: MAX_PET_NAME_LENGTH,
              })}
            </Text>
          </View>

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>{t('onboarding.petName.suggestionsLabel')}</Text>
            <View style={styles.suggestionsRow}>
              {suggestions.map((suggestion) => (
                <Chip
                  key={suggestion}
                  label={suggestion}
                  selected={trimmedName === suggestion}
                  disabled={updatePet.isPending}
                  onPress={() => {
                    setNameInput(suggestion.slice(0, MAX_PET_NAME_LENGTH));
                    setErrorBanner(null);
                  }}
                  testID={`pet-name-suggestion-${suggestion}`}
                />
              ))}
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>{t('onboarding.petName.colorLabel')}</Text>
            <View style={styles.colorsRow}>
              {PET_COLORS.map((colorOption) => {
                const isSelected = selectedColor === colorOption;
                return (
                  <Pressable
                    key={colorOption}
                    accessibilityRole="button"
                    accessibilityLabel={t(`pet.color.${colorOption}`)}
                    accessibilityState={{ selected: isSelected }}
                    disabled={updatePet.isPending}
                    onPress={() => setSelectedColorOverride(colorOption)}
                    testID={`pet-color-${colorOption}`}
                    style={[
                      styles.colorOuterRing,
                      isSelected ? styles.colorOuterRingSelected : styles.colorOuterRingDefault,
                    ]}
                  >
                    <View
                      style={[
                        styles.colorFill,
                        { backgroundColor: theme.colors.petColors[colorOption] },
                      ]}
                    >
                      {isSelected ? (
                        <View testID={`pet-color-${colorOption}-selected`}>
                          <SwatchCheckIcon />
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {errorBanner ? (
            <NoticeBanner
              variant={errorBanner.isOffline ? 'warning' : 'error'}
              message={errorBanner.message}
              actionLabel={t('common.retry')}
              onAction={() => {
                void handleContinue();
              }}
              actionDisabled={updatePet.isPending}
              testID="pet-name-error-banner"
            />
          ) : null}

          <View style={styles.spacer} />

          <View style={styles.footerBlock}>
            <Button
              label={t('common.continue')}
              variant="primary"
              fullWidth
              disabled={!isReady || updatePet.isPending}
              loading={updatePet.isPending}
              onPress={() => {
                void handleContinue();
              }}
              testID="pet-name-continue"
            />
            {!isReady ? (
              <Text style={styles.helperText}>{t('onboarding.petName.emptyHelper')}</Text>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.md,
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
  petPreview: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: theme.spacing.xs,
  },
  fieldBlock: {
    gap: theme.spacing.xs,
  },
  counter: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'right',
  },
  sectionBlock: {
    gap: theme.spacing.sm,
  },
  sectionLabel: {
    ...theme.typography.labelStrong,
    color: theme.colors.foreground,
  },
  suggestionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  colorsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
  },
  colorOuterRing: {
    width: theme.sizes.minTouchTarget,
    height: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.chip,
    padding: theme.spacing.xxxs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorOuterRingDefault: {
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.transparent,
    backgroundColor: theme.colors.transparent,
  },
  colorOuterRingSelected: {
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.surface,
  },
  colorFill: {
    width: '100%',
    height: '100%',
    borderRadius: theme.radii.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spacer: {
    flex: 1,
  },
  footerBlock: {
    gap: theme.spacing.sm,
  },
  helperText: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
});
