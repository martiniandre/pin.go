import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, Text, View } from 'react-native';

import type { PetColor, PetState } from '@/shared/api/types';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, Chip } from '@/shared/ui';

import { HeartsBar } from './HeartsBar';
import { PetDrop, type PetDropProps } from './PetDrop';

export interface SharePetCardModalProps {
  visible: boolean;
  petName: string;
  petColor: PetColor;
  petState: PetState;
  petScene?: PetDropProps['scene'];
  petAccessory?: PetDropProps['accessory'];
  lives: number;
  maxLives: number;
  streak: number;
  onClose: () => void;
}

/**
 * Shareable pet & streak card (RF-60). Always free, guilt-free, and never mentions volume or body.
 */
export function SharePetCardModal({
  visible,
  petName,
  petColor,
  petState,
  petScene,
  petAccessory,
  lives,
  maxLives,
  streak,
  onClose,
}: SharePetCardModalProps) {
  const { t } = useTranslation();
  const [sharing, setSharing] = useState(false);

  const streakLabel =
    streak === 1
      ? t('home.streakSingleDay')
      : t('home.streakDays', { count: streak });

  const handleShare = async () => {
    if (sharing) {
      return;
    }
    setSharing(true);
    try {
      await Share.share({
        title: t('petCard.shareTitle', { name: petName }),
        message: t('petCard.shareMessage', {
          name: petName,
          streak: streakLabel,
          lives,
          maxLives,
        }),
      });
    } finally {
      setSharing(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      title={t('petCard.modalTitle')}
      closeLabel={t('common.close')}
      onClose={onClose}
      testID="share-pet-card-modal"
    >
      <View style={styles.cardCanvas} testID="share-pet-card-preview">
        <PetDrop
          state={petState}
          color={petColor}
          scene={petScene}
          accessory={petAccessory}
          name={petName}
          size={theme.sizes.petSetupSize}
          reduceMotion
        />
        <Text style={styles.petName}>{petName}</Text>
        <HeartsBar lives={lives} maxLives={maxLives} />
        <View style={styles.chipsRow}>
          <Chip label={streakLabel} variant="primary" />
          <Chip label={t(`pet.stateChip.${petState}`)} variant="success" />
        </View>
        <Text style={styles.watermark}>pin.go</Text>
      </View>

      <Text style={styles.caption}>{t('petCard.caption')}</Text>

      <Button
        label={t('petCard.shareButton')}
        variant="primary"
        fullWidth
        loading={sharing}
        onPress={() => {
          void handleShare();
        }}
        testID="share-pet-card-submit"
      />
    </AppModal>
  );
}

const styles = StyleSheet.create({
  cardCanvas: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radii.card,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.border,
    paddingVertical: theme.spacing.xl,
    paddingHorizontal: theme.spacing.lg,
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  petName: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    marginTop: theme.spacing.xxs,
  },
  watermark: {
    ...theme.typography.labelStrong,
    color: theme.colors.primary,
    marginTop: theme.spacing.xs,
  },
  caption: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
});
