import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { PetDrop } from '@/features/pet/components/PetDrop';
import {
  defaultShareCardPort,
  type ShareCardPort,
  type ShareCardViewHandle,
} from '@/features/pet/lib/shareCardImage';
import type { PetColor } from '@/shared/api/types';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, Chip } from '@/shared/ui';

import type { ConsistencyMilestone } from '../lib/milestones';

export interface ShareMilestoneCardModalProps {
  visible: boolean;
  milestone: ConsistencyMilestone | null;
  petName?: string;
  petColor?: PetColor;
  onClose: () => void;
  sharePort?: ShareCardPort;
}

/**
 * Shareable PNG card for unlocked consistency milestones (never volume-based, guilt-free).
 */
export function ShareMilestoneCardModal({
  visible,
  milestone,
  petName = 'Pingo',
  petColor = 'blue',
  onClose,
  sharePort = defaultShareCardPort,
}: ShareMilestoneCardModalProps) {
  const { t } = useTranslation();
  const [sharing, setSharing] = useState(false);
  const cardRef = useRef<ShareCardViewHandle | null>(null);

  if (!milestone) {
    return null;
  }

  const milestoneTitle = t(`premium.dashboard.milestones.items.${milestone.id}`);

  const handleShare = async () => {
    if (sharing) {
      return;
    }
    setSharing(true);
    try {
      const title = t('premium.dashboard.milestones.shareTitle');
      await sharePort.shareCard(cardRef, {
        dialogTitle: title,
        fallbackTitle: title,
        fallbackMessage: t('premium.dashboard.milestones.shareMessage', {
          days: milestone.days,
          label: milestoneTitle,
          name: petName,
        }),
      });
    } finally {
      setSharing(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      title={t('premium.dashboard.milestones.shareModalTitle')}
      closeLabel={t('common.close')}
      onClose={onClose}
      testID="share-milestone-modal"
    >
      <View
        ref={cardRef}
        collapsable={false}
        style={styles.cardCanvas}
        testID="share-milestone-preview"
      >
        <Chip
          label={t('premium.dashboard.milestones.badgeUnlocked')}
          variant="success"
        />
        <PetDrop
          state="happy"
          color={petColor}
          name={petName}
          event="celebrate"
          size={theme.sizes.petPreviewSize}
          reduceMotion
        />
        <Text style={styles.daysBig}>{t('premium.dashboard.daysValue', { count: milestone.days })}</Text>
        <Text style={styles.milestoneLabel}>{milestoneTitle}</Text>
        <Text style={styles.watermark}>pin.go</Text>
      </View>

      <Button
        label={t('premium.dashboard.milestones.shareButton')}
        variant="primary"
        fullWidth
        loading={sharing}
        onPress={() => {
          void handleShare();
        }}
        testID="share-milestone-submit"
      />
    </AppModal>
  );
}

const styles = StyleSheet.create({
  cardCanvas: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radii.card,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.borderSubtle,
    padding: theme.spacing.lg,
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  daysBig: {
    ...theme.typography.largeNumber,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  milestoneLabel: {
    ...theme.typography.subHeaderTitle,
    color: theme.colors.primarySoftForeground,
    textAlign: 'center',
  },
  watermark: {
    ...theme.typography.labelStrong,
    color: theme.colors.mutedForeground,
    marginTop: theme.spacing.xxs,
  },
});
