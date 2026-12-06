import React from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PetDrop } from '@/features/pet/components/PetDrop';
import type { PetColor, PetState } from '@/features/pet/types';
import { theme } from '@/shared/theme/tokens';
import { Button, NoticeBanner } from '@/shared/ui';

import { formatVolumeNumber } from '../utils/formatters';

import { InfoCircleIcon } from './WaterIcons';

export interface SafetyCapModalProps {
  visible: boolean;
  petName: string;
  petColor: PetColor;
  petState: PetState;
  totalMl: number;
  safetyCapMl: number;
  isSubmitting?: boolean;
  onDismiss: () => void;
  onConfirmAnyway: () => void;
}

/**
 * Screen 11 (Teto de segurança): gentle warning when daily volume reaches/exceeds the safety cap (RF-31, RNF-14).
 */
export function SafetyCapModal({
  visible,
  petName,
  petColor,
  petState,
  totalMl,
  safetyCapMl,
  isSubmitting = false,
  onDismiss,
  onConfirmAnyway,
}: SafetyCapModalProps) {
  const { t, i18n } = useTranslation();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
      statusBarTranslucent
    >
      <View style={styles.backdrop} accessibilityViewIsModal>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.understood')}
          onPress={onDismiss}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.sheet} testID="safety-cap-modal">
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <PetDrop
              state={petState}
              color={petColor}
              name={petName}
              event="calm"
              size={theme.sizes.petSafetySize}
            />

            <Text accessibilityRole="header" style={styles.title}>
              {t('safetyCap.title')}
            </Text>

            <Text style={styles.body}>
              {t('safetyCap.body', {
                total: formatVolumeNumber(totalMl, i18n.language),
                cap: formatVolumeNumber(safetyCapMl, i18n.language),
                name: petName,
              })}
            </Text>

            <NoticeBanner
              variant="warning"
              icon={<InfoCircleIcon color={theme.colors.warningForeground} />}
              message={t('safetyCap.warning')}
              style={styles.warningBanner}
            />
          </ScrollView>

          <View style={styles.actions}>
            <Button
              label={t('common.understood')}
              variant="primary"
              fullWidth
              disabled={isSubmitting}
              onPress={onDismiss}
              testID="safety-cap-dismiss"
            />
            <Button
              label={t('safetyCap.confirmAnyway')}
              variant="secondary"
              fullWidth
              loading={isSubmitting}
              onPress={onConfirmAnyway}
              testID="safety-cap-confirm"
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: theme.colors.modalBackdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radii.sheet,
    borderTopRightRadius: theme.radii.sheet,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.screenHorizontal,
    paddingBottom: theme.spacing.safeBottom,
    maxHeight: '85%',
    gap: theme.spacing.xl,
  },
  scrollArea: {
    flexGrow: 0,
  },
  scrollContent: {
    alignItems: 'center',
    gap: theme.spacing.smd,
  },
  title: {
    ...theme.typography.homeHeadline,
    color: theme.colors.foreground,
    textAlign: 'center',
    marginTop: theme.spacing.xxs,
  },
  body: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  warningBanner: {
    width: '100%',
    marginTop: theme.spacing.xxs,
  },
  actions: {
    gap: theme.spacing.smd,
  },
});
