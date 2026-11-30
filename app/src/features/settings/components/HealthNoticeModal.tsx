import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { theme } from '@/shared/theme/tokens';
import { AppModal, NoticeBanner } from '@/shared/ui';

import { InfoCircleIcon } from './SettingsIcons';

export interface HealthNoticeModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Displays the mandatory medical disclaimer and fluid restriction guidance (RF-32, RNF-25).
 */
export function HealthNoticeModal({ visible, onClose }: HealthNoticeModalProps) {
  const { t } = useTranslation();

  return (
    <AppModal
      visible={visible}
      title={t('profile.healthNotice.title')}
      onClose={onClose}
      closeLabel={t('common.understood')}
      testID="health-notice-modal"
    >
      <NoticeBanner
        variant="warning"
        icon={<InfoCircleIcon color={theme.colors.warningForeground} />}
        message={t('profile.healthNotice.body')}
      />
      <Text style={styles.note}>{t('onboarding.terms.whatWeKeepBody')}</Text>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  note: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
});
