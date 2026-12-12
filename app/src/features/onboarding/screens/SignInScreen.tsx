import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  OAuthClientError,
  isNetworkError,
  mapErrorToTranslationKey,
} from '@/shared/api/client';
import { normalizeLanguage, setAppLanguage } from '@/shared/i18n';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Button, NoticeBanner } from '@/shared/ui';

import { LegalDocumentModal, type LegalDocumentKind } from '../components/LegalDocumentModal';
import { GoogleIcon, MailIcon } from '../components/ProviderIcons';
import { WelcomeMascot } from '../components/WelcomeMascot';

export interface SignInScreenProps {
  onNavigateToHome?: () => void;
  onNavigateToEmailLogin?: () => void;
  onNavigateToEmailSignup?: () => void;
  googleSignInEnabled?: boolean;
}

interface ErrorBannerState {
  message: string;
  variant: 'warning' | 'error' | 'info';
  canRetryGoogle: boolean;
}

/**
 * Screen 1 (Boas-vindas / Entrar): clean welcome hub with Google Sign-In and dedicated
 * navigation to separate Email Sign-In and Create Account screens (RF-01).
 */
export function SignInScreen({
  onNavigateToHome,
  onNavigateToEmailLogin,
  onNavigateToEmailSignup,
  googleSignInEnabled = Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) ||
    process.env.NODE_ENV === 'test',
}: SignInScreenProps) {
  const { t, i18n } = useTranslation();
  const { signInWithGoogle } = useAuth();
  const activeLanguage = normalizeLanguage(i18n.language);

  const [isGooglePending, setIsGooglePending] = useState(false);
  const [banner, setBanner] = useState<ErrorBannerState | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentKind | null>(null);

  const handleGooglePress = async () => {
    if (isGooglePending) {
      return;
    }
    setBanner(null);
    setIsGooglePending(true);
    try {
      await signInWithGoogle();
      onNavigateToHome?.();
    } catch (error) {
      if (error instanceof OAuthClientError && error.code === 'OAUTH_CANCELLED') {
        setBanner({
          message: t(mapErrorToTranslationKey(error)),
          variant: 'info',
          canRetryGoogle: false,
        });
      } else {
        setBanner({
          message: t(mapErrorToTranslationKey(error)),
          variant: isNetworkError(error) ? 'warning' : 'error',
          canRetryGoogle: true,
        });
      }
    } finally {
      setIsGooglePending(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <View style={styles.langPill} accessibilityRole="radiogroup">
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: activeLanguage === 'pt-BR' }}
              onPress={() => {
                void setAppLanguage('pt-BR');
              }}
              style={[
                styles.langOption,
                activeLanguage === 'pt-BR' && styles.langOptionActive,
              ]}
              testID="signin-lang-pt"
            >
              <Text
                style={[
                  styles.langText,
                  activeLanguage === 'pt-BR' && styles.langTextActive,
                ]}
              >
                PT
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: activeLanguage === 'en' }}
              onPress={() => {
                void setAppLanguage('en');
              }}
              style={[
                styles.langOption,
                activeLanguage === 'en' && styles.langOptionActive,
              ]}
              testID="signin-lang-en"
            >
              <Text
                style={[
                  styles.langText,
                  activeLanguage === 'en' && styles.langTextActive,
                ]}
              >
                EN
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.hero}>
          <WelcomeMascot
            accessibilityLabel={t('auth.signIn.mascotAlt')}
            size={theme.sizes.mascotHeroSize}
            testID="signin-mascot"
          />
          <Text accessibilityRole="header" style={styles.brandWordmark}>
            {t('app.brandPrefix')}
            <Text style={styles.brandSuffix}>{t('app.brandSuffix')}</Text>
          </Text>
          <Text style={styles.subtitle}>{t('auth.signIn.subtitle')}</Text>
        </View>

        <View style={styles.actionsSection}>
          {banner ? (
            <NoticeBanner
              variant={banner.variant}
              message={banner.message}
              actionLabel={banner.canRetryGoogle ? t('common.retry') : undefined}
              onAction={
                banner.canRetryGoogle
                  ? () => {
                      void handleGooglePress();
                    }
                  : undefined
              }
              actionDisabled={isGooglePending}
              testID="signin-error-banner"
            />
          ) : null}

          <View style={styles.providerStack}>
            {googleSignInEnabled ? (
              <Button
                label={t('auth.signIn.continueGoogle')}
                variant="secondary"
                fullWidth
                loading={isGooglePending}
                leftIcon={<GoogleIcon />}
                onPress={() => {
                  void handleGooglePress();
                }}
                testID="signin-google-button"
              />
            ) : null}

            <Button
              label={t('auth.signIn.continueEmail')}
              variant={googleSignInEnabled ? 'secondary' : 'primary'}
              fullWidth
              disabled={isGooglePending}
              leftIcon={
                <MailIcon
                  color={
                    isGooglePending
                      ? theme.colors.disabledForeground
                      : googleSignInEnabled
                        ? theme.colors.foreground
                        : theme.colors.primaryForeground
                  }
                />
              }
              onPress={onNavigateToEmailLogin}
              testID="signin-email-button"
            />

            <Pressable
              accessibilityRole="button"
              disabled={isGooglePending}
              onPress={onNavigateToEmailSignup}
              style={styles.signupPrompt}
              testID="signin-create-account-button"
            >
              <Text style={styles.signupPromptText}>
                {t('auth.otp.noAccountYet')}{' '}
                <Text style={styles.signupPromptLink}>{t('auth.signIn.emailModeSignup')}</Text>
              </Text>
            </Pressable>
          </View>

          <Text style={styles.footerText}>
            {t('auth.signIn.footerPrefix')}
            <Text
              accessibilityRole="link"
              onPress={() => setLegalDoc('terms')}
              style={styles.footerLink}
            >
              {t('auth.signIn.termsLink')}
            </Text>
            {t('auth.signIn.footerMiddle')}
            <Text
              accessibilityRole="link"
              onPress={() => setLegalDoc('privacy')}
              style={styles.footerLink}
            >
              {t('auth.signIn.privacyLink')}
            </Text>
            {t('auth.signIn.footerSuffix')}
          </Text>
        </View>
      </ScrollView>

      {legalDoc ? (
        <LegalDocumentModal document={legalDoc} onClose={() => setLegalDoc(null)} />
      ) : null}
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
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  langPill: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surface,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.chip,
    padding: 3,
    gap: 2,
  },
  langOption: {
    minWidth: 40,
    minHeight: 32,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.radii.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langOptionActive: {
    backgroundColor: theme.colors.primary,
  },
  langText: {
    ...theme.typography.tabLabel,
    color: theme.colors.mutedForeground,
  },
  langTextActive: {
    color: theme.colors.primaryForeground,
  },
  hero: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
  },
  brandWordmark: {
    ...theme.typography.brandTitle,
    color: theme.colors.foreground,
    marginTop: theme.spacing.xxl,
    textAlign: 'center',
  },
  brandSuffix: {
    color: theme.colors.primary,
  },
  subtitle: {
    ...theme.typography.leadBody,
    color: theme.colors.foreground,
    textAlign: 'center',
    marginTop: theme.spacing.sm,
    maxWidth: theme.sizes.modalMaxWidth,
  },
  actionsSection: {
    gap: theme.spacing.md,
  },
  providerStack: {
    gap: theme.spacing.md,
  },
  signupPrompt: {
    minHeight: theme.sizes.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xs,
  },
  signupPromptText: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  signupPromptLink: {
    ...theme.typography.label,
    color: theme.colors.link,
  },
  footerText: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  footerLink: {
    color: theme.colors.link,
    fontWeight: theme.typography.label.fontWeight,
    textDecorationLine: 'underline',
  },
});
