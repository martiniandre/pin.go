import React from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { theme } from '@/shared/theme/tokens';
import { AppModal, Button } from '@/shared/ui';

export type LegalDocumentKind = 'terms' | 'privacy';

export interface LegalDocumentModalProps {
  document: LegalDocumentKind | null;
  onClose: () => void;
}

function parseSafeHttpsUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function getExternalLegalUrl(document: LegalDocumentKind | null): string | null {
  const apiBase = parseSafeHttpsUrl(process.env.EXPO_PUBLIC_API_URL)?.replace(/\/+$/, '') ?? null;
  if (document === 'privacy') {
    return (
      parseSafeHttpsUrl(process.env.EXPO_PUBLIC_PRIVACY_URL) ??
      (apiBase ? `${apiBase}/privacy` : null)
    );
  }
  if (document === 'terms') {
    return (
      parseSafeHttpsUrl(process.env.EXPO_PUBLIC_TERMS_URL) ??
      (apiBase ? `${apiBase}/terms` : null)
    );
  }
  return null;
}

/**
 * Accessible legal summary modal for Terms of Use and Privacy Policy links in onboarding,
 * with optional external link to the hosted LGPD document when configured.
 */
export function LegalDocumentModal({ document, onClose }: LegalDocumentModalProps) {
  const { t } = useTranslation();

  const title =
    document === 'privacy' ? t('legal.privacyTitle') : t('legal.termsTitle');
  const body =
    document === 'privacy' ? t('legal.privacyBody') : t('legal.termsBody');
  const externalUrl = getExternalLegalUrl(document);

  return (
    <AppModal
      visible={document !== null}
      title={title}
      onClose={onClose}
      closeLabel={t('common.understood')}
      testID="legal-document-modal"
    >
      <View style={styles.content}>
        <Text style={styles.body}>{body}</Text>
        {externalUrl ? (
          <Button
            variant="secondary"
            label={t('legal.openFullDocument')}
            onPress={() => {
              void Linking.openURL(externalUrl);
            }}
            testID="legal-open-external-button"
          />
        ) : null}
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: theme.spacing.md,
  },
  body: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
  },
});
