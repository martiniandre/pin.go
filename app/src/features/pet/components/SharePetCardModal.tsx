import React from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, Card, Chip } from '@/shared/ui';

import type { PetColor, PetState } from '../types';
import { HeartsBar } from './HeartsBar';
import { PetDrop } from './PetDrop';

export interface SharePetCardModalProps {
  visible: boolean;
  petName: string;
  petColor: PetColor;
  petState: PetState;
  streak: number;
  lives: number;
  maxLives: number;
  onClose: () => void;
}

/**
 * Shareable pet card (RF-60, always free). Never shares volume or rankings.
 */
export function SharePetCardModal({
  visible,
  petName,
  petColor,
  petState,
  streak,
  lives,
  maxLives,
  onClose,
}: SharePetCardModalProps) {
  const { t } = useTranslation();

  const handleShare = async () => {
    await Share.share({
      title: t('shareCard.shareTitle', { name: petName }),
      message: t('shareCard.shareMessage', { name: petName, streak }),
    });
  };

  return (
    <AppModal
      visible={visible}
      title={t('shareCard.title')}
      closeLabel={t('common.close')}
      onClose={onClose}
      testID="share-pet-card-modal"
    >
      <View style={styles.body}>
        <Card radius="default" padding="lg" style={styles.previewCard} testID="share-pet-preview">
          <Text style={styles.brand}>
            {t('app.brandPrefix')}
            <Text style={styles.brandAccent}>{t('app.brandSuffix')}</Text>
          </Text>
          <PetDrop state={petState} color={petColor} name={petName} reduceMotion />
          <Text style={styles.petName}>{petName}</Text>
          <HeartsBar lives={lives} maxLives={maxLives} />
          <View style={styles.chips}>
            <Chip label={t(`pet.stateChip.${petState}`)} variant="success" />
            <Chip label={t('home.streakChip', { count: streak })} variant="default" />
          </View>
        </Card>

        <Button
          label={t('shareCard.shareButton')}
          variant="primary"
          onPress={() => {
            void handleShare();
          }}
          testID="share-pet-submit"
        />
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: theme.spacing.md,
  },
  previewCard: {
    alignItems: 'center',
    gap: theme.spacing.sm,
    backgroundColor: theme.colors.background,
  },
  brand: {
    ...theme.typography.sectionTitle,
    color: theme.colors.foreground,
  },
  brandAccent: {
    color: theme.colors.primary,
  },
  petName: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
});
