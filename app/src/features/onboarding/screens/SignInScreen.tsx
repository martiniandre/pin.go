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

import {
  OAuthClientError,
  isNetworkError,
  mapErrorToTranslationKey,
} from '@/shared/api/client';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, CheckboxRow, Chip, NoticeBanner, TextField } from '@/shared/ui';

import { LegalDocumentModal, type LegalDocumentKind } from '../components/LegalDocumentModal';
import { PasswordResetModal } from '../components/PasswordResetModal';
import { AppleIcon, GoogleIcon, MailIcon } from '../components/ProviderIcons';
import { WelcomeMascot } from '../components/WelcomeMascot';

export interface SignInScreenProps {
  onNavigateToHome?: () => void;
}

type SignInMode = 'providers' | 'email-login' | 'email-signup';
type PendingAction = 'apple' | 'google' | 'email' | null;

interface ErrorBannerState {
  message: string;
  variant: 'warning' | 'error' | 'info';
  retryTarget: 'apple' | 'google' | 'email' | null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

/**
 * Screen 1 (Entrar): faithful to Main.html with Apple, Google, and integrated email login/signup flows.
 */
export function SignInScreen({ onNavigateToHome }: SignInScreenProps) {
  const { t } = useTranslation();
  const { signInWithApple, signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();

  const [mode, setMode] = useState<SignInMode>('providers');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    terms?: string;
  }>({});
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [banner, setBanner] = useState<ErrorBannerState | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentKind | null>(null);
  const [resetModalVisible, setResetModalVisible] = useState(false);

  const isBusy = pendingAction !== null;

  const handleAuthFailure = (error: unknown, target: 'apple' | 'google' | 'email') => {
    if (error instanceof OAuthClientError && error.code === 'OAUTH_CANCELLED') {
      setBanner({
        message: t(mapErrorToTranslationKey(error)),
        variant: 'info',
        retryTarget: null,
      });
      return;
    }

    setBanner({
      message: t(mapErrorToTranslationKey(error)),
      variant: isNetworkError(error) ? 'warning' : 'error',
      retryTarget: target,
    });
  };

  const handleApplePress = async () => {
    setBanner(null);
    setPendingAction('apple');
    try {
      await signInWithApple();
      onNavigateToHome?.();
    } catch (error) {
      handleAuthFailure(error, 'apple');
    } finally {
      setPendingAction(null);
    }
  };

  const handleGooglePress = async () => {
    setBanner(null);
    setPendingAction('google');
    try {
      await signInWithGoogle();
      onNavigateToHome?.();
    } catch (error) {
      handleAuthFailure(error, 'google');
    } finally {
      setPendingAction(null);
    }
  };

  const handleSwitchMode = (nextMode: SignInMode) => {
    setMode(nextMode);
    setBanner(null);
    setFieldErrors({});
  };

  const validateEmailForm = (): boolean => {
    const nextErrors: { email?: string; password?: string; terms?: string } = {};
    if (!EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = t('auth.signIn.validationEmail');
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = t('auth.signIn.validationPassword');
    }
    if (mode === 'email-signup' && !termsAccepted) {
      nextErrors.terms = t('auth.signIn.validationTerms');
    }
    setFieldErrors(nextErrors);
    return !nextErrors.email && !nextErrors.password && !nextErrors.terms;
  };

  const handleEmailSubmit = async () => {
    setBanner(null);
    if (!validateEmailForm()) {
      return;
    }

    setPendingAction('email');
    try {
      if (mode === 'email-signup') {
        await signUpWithEmail({ email, password, displayName, termsAccepted });
      } else {
        await signInWithEmail({ email, password });
      }
      onNavigateToHome?.();
    } catch (error) {
      handleAuthFailure(error, 'email');
    } finally {
      setPendingAction(null);
    }
  };

  const handleRetry = () => {
    if (!banner?.retryTarget || isBusy) {
      return;
    }
    if (banner.retryTarget === 'apple') {
      void handleApplePress();
      return;
    }
    if (banner.retryTarget === 'google') {
      void handleGooglePress();
      return;
    }
    void handleEmailSubmit();
  };

  const isEmailMode = mode !== 'providers';
  const isSignup = mode === 'email-signup';

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            isEmailMode && styles.scrollContentEmail,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.hero, !isEmailMode && styles.heroExpanded]}>
            <WelcomeMascot
              accessibilityLabel={t('auth.signIn.mascotAlt')}
              size={
                isEmailMode
                  ? theme.sizes.skeletonCardHeight
                  : theme.sizes.mascotHeroSize
              }
              testID="signin-mascot"
            />
            <Text
              accessibilityRole="header"
              style={[
                styles.brandWordmark,
                isEmailMode && styles.brandWordmarkCompact,
              ]}
            >
              {t('app.brandPrefix')}
              <Text style={styles.brandSuffix}>{t('app.brandSuffix')}</Text>
            </Text>
            {!isEmailMode ? (
              <Text style={styles.subtitle}>{t('auth.signIn.subtitle')}</Text>
            ) : null}
          </View>

          <View style={styles.actionsSection}>
            {banner ? (
              <NoticeBanner
                variant={banner.variant}
                message={banner.message}
                actionLabel={banner.retryTarget ? t('common.retry') : undefined}
                onAction={banner.retryTarget ? handleRetry : undefined}
                actionDisabled={isBusy}
                testID="signin-error-banner"
              />
            ) : null}

            {!isEmailMode ? (
              <View style={styles.providerStack}>
                <Button
                  label={t('auth.signIn.continueApple')}
                  variant="apple"
                  fullWidth
                  loading={pendingAction === 'apple'}
                  disabled={isBusy && pendingAction !== 'apple'}
                  leftIcon={
                    <AppleIcon
                      color={
                        isBusy && pendingAction !== 'apple'
                          ? theme.colors.disabledForeground
                          : theme.colors.appleForeground
                      }
                    />
                  }
                  onPress={() => {
                    void handleApplePress();
                  }}
                  testID="signin-apple-button"
                />
                <Button
                  label={t('auth.signIn.continueGoogle')}
                  variant="secondary"
                  fullWidth
                  loading={pendingAction === 'google'}
                  disabled={isBusy && pendingAction !== 'google'}
                  leftIcon={<GoogleIcon />}
                  onPress={() => {
                    void handleGooglePress();
                  }}
                  testID="signin-google-button"
                />
                <Button
                  label={t('auth.signIn.continueEmail')}
                  variant="secondary"
                  fullWidth
                  disabled={isBusy}
                  leftIcon={
                    <MailIcon
                      color={
                        isBusy ? theme.colors.disabledForeground : theme.colors.foreground
                      }
                    />
                  }
                  onPress={() => handleSwitchMode('email-login')}
                  testID="signin-email-button"
                />
              </View>
            ) : (
              <Card radius="md" padding="lg" style={styles.emailCard} testID="signin-email-form">
                <View accessibilityRole="tablist" style={styles.modeTabs}>
                  <Chip
                    label={t('auth.signIn.emailModeLogin')}
                    selected={!isSignup}
                    disabled={isBusy}
                    accessibilityRole="tab"
                    onPress={() => handleSwitchMode('email-login')}
                    style={styles.modeTabChip}
                    testID="signin-mode-login"
                  />
                  <Chip
                    label={t('auth.signIn.emailModeSignup')}
                    selected={isSignup}
                    disabled={isBusy}
                    accessibilityRole="tab"
                    onPress={() => handleSwitchMode('email-signup')}
                    style={styles.modeTabChip}
                    testID="signin-mode-signup"
                  />
                </View>

                {isSignup ? (
                  <TextField
                    label={t('auth.signIn.displayNameLabel')}
                    placeholder={t('auth.signIn.displayNamePlaceholder')}
                    value={displayName}
                    onChangeText={setDisplayName}
                    editable={!isBusy}
                    autoCapitalize="words"
                    autoComplete="name"
                    textContentType="name"
                    maxLength={80}
                    testID="signin-displayname-input"
                  />
                ) : null}

                <TextField
                  label={t('auth.signIn.emailLabel')}
                  placeholder={t('auth.signIn.emailPlaceholder')}
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  editable={!isBusy}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  error={fieldErrors.email}
                  testID="signin-email-input"
                />

                <TextField
                  label={t('auth.signIn.passwordLabel')}
                  placeholder={t('auth.signIn.passwordPlaceholder')}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                  editable={!isBusy}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  textContentType={isSignup ? 'newPassword' : 'password'}
                  helperText={isSignup ? t('auth.signIn.passwordHelper') : undefined}
                  error={fieldErrors.password}
                  testID="signin-password-input"
                />

                {isSignup ? (
                  <View style={styles.termsSection}>
                    <CheckboxRow
                      checked={termsAccepted}
                      onValueChange={(nextValue) => {
                        setTermsAccepted(nextValue);
                        if (nextValue && fieldErrors.terms) {
                          setFieldErrors((prev) => ({ ...prev, terms: undefined }));
                        }
                      }}
                      disabled={isBusy}
                      label={t('auth.signIn.acceptTerms')}
                      style={styles.termsCheckboxRow}
                      testID="signin-terms-checkbox"
                    />
                    <View style={styles.termsLinksRow}>
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={t('auth.signIn.termsLink')}
                        onPress={() => setLegalDoc('terms')}
                        testID="signin-terms-link"
                        style={({ pressed }) => [
                          styles.legalLinkButton,
                          pressed && { backgroundColor: theme.colors.secondaryHover },
                        ]}
                      >
                        <Text style={styles.termsLinkText}>{t('auth.signIn.termsLink')}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={t('auth.signIn.privacyLink')}
                        onPress={() => setLegalDoc('privacy')}
                        testID="signin-privacy-link"
                        style={({ pressed }) => [
                          styles.legalLinkButton,
                          pressed && { backgroundColor: theme.colors.secondaryHover },
                        ]}
                      >
                        <Text style={styles.termsLinkText}>{t('auth.signIn.privacyLink')}</Text>
                      </Pressable>
                    </View>
                    {fieldErrors.terms ? (
                      <Text
                        accessibilityRole="alert"
                        style={styles.termsError}
                        testID="signin-terms-error"
                      >
                        {fieldErrors.terms}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                <Button
                  label={
                    isSignup ? t('auth.signIn.submitSignup') : t('auth.signIn.submitLogin')
                  }
                  variant="primary"
                  fullWidth
                  loading={pendingAction === 'email'}
                  disabled={isBusy && pendingAction !== 'email'}
                  onPress={() => {
                    void handleEmailSubmit();
                  }}
                  testID="signin-email-submit"
                />

                {!isSignup ? (
                  <Button
                    label={t('auth.recovery.forgotPasswordLink')}
                    variant="ghost"
                    fullWidth
                    disabled={isBusy}
                    onPress={() => setResetModalVisible(true)}
                    testID="signin-forgot-password"
                  />
                ) : null}

                <Button
                  label={t('auth.signIn.backToProviders')}
                  variant="ghost"
                  fullWidth
                  disabled={isBusy}
                  onPress={() => handleSwitchMode('providers')}
                  testID="signin-back-providers"
                />
              </Card>
            )}

            {!isSignup ? (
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
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {legalDoc ? (
        <LegalDocumentModal document={legalDoc} onClose={() => setLegalDoc(null)} />
      ) : null}

      {resetModalVisible ? (
        <PasswordResetModal
          visible={resetModalVisible}
          initialEmail={email}
          onClose={() => setResetModalVisible(false)}
          onResetComplete={(targetEmail) => {
            setEmail(targetEmail);
            setPassword('');
            setBanner({
              variant: 'info',
              message: t('auth.recovery.resetSuccessNotice'),
              retryTarget: null,
            });
          }}
        />
      ) : null}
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
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.xxl,
  },
  scrollContentEmail: {
    justifyContent: 'flex-start',
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  hero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.sm,
  },
  heroExpanded: {
    flexGrow: 1,
    paddingVertical: theme.spacing.md,
  },
  brandWordmark: {
    ...theme.typography.brandTitle,
    color: theme.colors.foreground,
    marginTop: theme.spacing.xxl,
    textAlign: 'center',
  },
  brandWordmarkCompact: {
    marginTop: theme.spacing.sm,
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
  emailCard: {
    gap: theme.spacing.smd,
  },
  modeTabs: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  modeTabChip: {
    flex: 1,
    flexBasis: 0,
    alignSelf: 'stretch',
  },
  termsSection: {
    gap: theme.spacing.xxs,
  },
  termsCheckboxRow: {
    paddingVertical: theme.spacing.xs,
  },
  termsLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
    paddingLeft: theme.sizes.checkboxSize + theme.spacing.md,
  },
  legalLinkButton: {
    minHeight: theme.sizes.minTouchTarget,
    paddingHorizontal: theme.spacing.xs,
    borderRadius: theme.radii.checkbox,
    justifyContent: 'center',
  },
  termsLinkText: {
    ...theme.typography.caption,
    color: theme.colors.link,
    fontWeight: theme.typography.label.fontWeight,
    textDecorationLine: 'underline',
  },
  termsError: {
    ...theme.typography.caption,
    color: theme.colors.destructive,
    paddingLeft: theme.sizes.checkboxSize + theme.spacing.md,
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
