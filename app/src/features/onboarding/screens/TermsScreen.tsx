import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, CheckboxRow, NoticeBanner } from '@/shared/ui';

import { LegalDocumentModal, type LegalDocumentKind } from '../components/LegalDocumentModal';
import { ShieldIcon } from '../components/ProviderIcons';

export interface TermsScreenProps {
  onNavigateToNext?: () => void;
  onNavigateToHome?: () => void;
}

/**
 * Screen 2 (Termos e privacidade): faithful to Age.html with separate LGPD consents (RF-03, RNF-09) and standalone accessible links.
 */
export function TermsScreen({ onNavigateToNext, onNavigateToHome }: TermsScreenProps) {
  const { t } = useTranslation();
  const { submitRequiredConsents } = useAuth();

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [hydrationAccepted, setHydrationAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    isOffline: boolean;
  } | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentKind | null>(null);

  const bothAccepted = termsAccepted && hydrationAccepted;

  const handleContinue = async () => {
    if (!bothAccepted || isSubmitting) {
      return;
    }

    setErrorBanner(null);
    setIsSubmitting(true);
    try {
      await submitRequiredConsents();
      (onNavigateToNext ?? onNavigateToHome)?.();
    } catch (error) {
      setErrorBanner({
        message: t(mapErrorToTranslationKey(error)),
        isOffline: isNetworkError(error),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.step}>{t('onboarding.terms.step')}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {t('onboarding.terms.title')}
          </Text>
          <Text style={styles.subtitle}>{t('onboarding.terms.subtitle')}</Text>
        </View>

        <Card radius="sm" padding="none" style={styles.consentCard}>
          <CheckboxRow
            checked={termsAccepted}
            onValueChange={setTermsAccepted}
            disabled={isSubmitting}
            label={t('onboarding.terms.acceptTermsAccessibility')}
            style={styles.checkboxRow}
            testID="terms-checkbox-privacy"
          />

          <View style={styles.legalLinksRow}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('onboarding.terms.termsLink')}
              onPress={() => setLegalDoc('terms')}
              testID="terms-link-tos"
              style={({ pressed }) => [
                styles.legalLinkButton,
                pressed && { backgroundColor: theme.colors.secondaryHover },
              ]}
            >
              <Text style={styles.linkText}>{t('onboarding.terms.termsLink')}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('onboarding.terms.privacyLink')}
              onPress={() => setLegalDoc('privacy')}
              testID="terms-link-privacy"
              style={({ pressed }) => [
                styles.legalLinkButton,
                pressed && { backgroundColor: theme.colors.secondaryHover },
              ]}
            >
              <Text style={styles.linkText}>{t('onboarding.terms.privacyLink')}</Text>
            </Pressable>
          </View>

          <View style={styles.divider} />

          <CheckboxRow
            checked={hydrationAccepted}
            onValueChange={setHydrationAccepted}
            disabled={isSubmitting}
            label={t('onboarding.terms.acceptHydration')}
            style={styles.checkboxRow}
            testID="terms-checkbox-hydration"
          />
        </Card>

        <NoticeBanner
          variant="info"
          icon={<ShieldIcon color={theme.colors.foreground} />}
          title={t('onboarding.terms.whatWeKeepTitle')}
          message={t('onboarding.terms.whatWeKeepBody')}
          testID="terms-what-we-keep"
        />

        {errorBanner ? (
          <NoticeBanner
            variant={errorBanner.isOffline ? 'warning' : 'error'}
            message={errorBanner.message}
            actionLabel={t('common.retry')}
            onAction={() => {
              void handleContinue();
            }}
            actionDisabled={isSubmitting}
            testID="terms-error-banner"
          />
        ) : null}

        <View style={styles.spacer} />

        <View style={styles.footerBlock}>
          <Button
            label={t('common.continue')}
            variant="primary"
            fullWidth
            disabled={!bothAccepted || isSubmitting}
            loading={isSubmitting}
            onPress={() => {
              void handleContinue();
            }}
            testID="terms-continue-button"
          />
          {!bothAccepted ? (
            <Text style={styles.helperText}>{t('onboarding.terms.helper')}</Text>
          ) : null}
        </View>
      </ScrollView>

      <LegalDocumentModal document={legalDoc} onClose={() => setLegalDoc(null)} />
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
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.lg,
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
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
    marginTop: theme.spacing.xxxs,
  },
  consentCard: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xs,
  },
  checkboxRow: {
    paddingVertical: theme.spacing.md,
  },
  legalLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
    paddingLeft: theme.sizes.checkboxSize + theme.spacing.md,
    marginTop: -theme.spacing.xs,
    paddingBottom: theme.spacing.xs,
  },
  legalLinkButton: {
    minHeight: theme.sizes.minTouchTarget,
    paddingHorizontal: theme.spacing.xs,
    borderRadius: theme.radii.checkbox,
    justifyContent: 'center',
  },
  linkText: {
    ...theme.typography.label,
    color: theme.colors.link,
    textDecorationLine: 'underline',
  },
  divider: {
    height: theme.sizes.borderWidthThin,
    backgroundColor: theme.colors.borderSubtle,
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
