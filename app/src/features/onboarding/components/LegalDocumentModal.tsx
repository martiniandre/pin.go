import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { theme } from '@/shared/theme/tokens';
import { AppModal } from '@/shared/ui';

export type LegalDocumentKind = 'terms' | 'privacy';

export interface LegalDocumentModalProps {
  document: LegalDocumentKind | null;
  onClose: () => void;
}

/**
 * Accessible legal summary modal for Terms of Use and Privacy Policy links in onboarding.
 */
export function LegalDocumentModal({ document, onClose }: LegalDocumentModalProps) {
  const { t } = useTranslation();

  const title =
    document === 'privacy' ? t('legal.privacyTitle') : t('legal.termsTitle');
  const body =
    document === 'privacy' ? t('legal.privacyBody') : t('legal.termsBody');

  return (
    <AppModal
      visible={document !== null}
      title={title}
      onClose={onClose}
      closeLabel={t('common.understood')}
      testID="legal-document-modal"
    >
      <Text style={styles.body}>{body}</Text>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  body: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
  },
});
