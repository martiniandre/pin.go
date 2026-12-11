import React, { useEffect, useState } from 'react';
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

import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import type { EmailOtpPurpose } from '@/shared/api/types';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, CheckboxRow, NoticeBanner, ScreenHeader, TextField } from '@/shared/ui';

import { LegalDocumentModal, type LegalDocumentKind } from '../components/LegalDocumentModal';
import { ShieldIcon } from '../components/ProviderIcons';

export interface EmailAuthScreenProps {
  mode: EmailOtpPurpose;
  onBack?: () => void;
  onSuccess?: () => void;
  onSwitchMode?: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Dedicated passwordless 6-digit email OTP screen for Sign In or Create Account (RF-01).
 */
export function EmailAuthScreen({
  mode,
  onBack,
  onSuccess,
  onSwitchMode,
}: EmailAuthScreenProps) {
  const { t } = useTranslation();
  const { requestEmailOtp, verifyEmailOtp } = useAuth();

  const isSignup = mode === 'signup';
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    code?: string;
    terms?: string;
  }>({});
  const [isBusy, setIsBusy] = useState(false);
  const [banner, setBanner] = useState<{
    message: string;
    variant: 'warning' | 'error' | 'info' | 'success';
  } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentKind | null>(null);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const validateRequestForm = (): boolean => {
    const nextErrors: { email?: string; terms?: string } = {};
    if (!EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = t('auth.signIn.validationEmail');
    }
    if (isSignup && !termsAccepted) {
      nextErrors.terms = t('auth.signIn.validationTerms');
    }
    setFieldErrors(nextErrors);
    return !nextErrors.email && !nextErrors.terms;
  };

  const handleRequestCode = async () => {
    if (isBusy) {
      return;
    }
    setBanner(null);
    if (!validateRequestForm()) {
      return;
    }

    setIsBusy(true);
    try {
      await requestEmailOtp({ email: email.trim(), purpose: mode });
      setStep('verify');
      setCode('');
      setFieldErrors({});
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setBanner({
        variant: 'info',
        message: t('auth.otp.codeSentBanner', { email: email.trim() }),
      });
    } catch (error) {
      setBanner({
        variant: isNetworkError(error) ? 'warning' : 'error',
        message: t(mapErrorToTranslationKey(error)),
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyCode = async () => {
    if (isBusy) {
      return;
    }
    setBanner(null);
    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length !== OTP_LENGTH) {
      setFieldErrors({ code: t('auth.otp.validationCode') });
      return;
    }

    setIsBusy(true);
    try {
      await verifyEmailOtp({
        email: email.trim(),
        code: cleaned,
        purpose: mode,
        displayName: isSignup ? displayName : undefined,
        termsAccepted: isSignup ? termsAccepted : false,
      });
      onSuccess?.();
    } catch (error) {
      setBanner({
        variant: isNetworkError(error) ? 'warning' : 'error',
        message: t(mapErrorToTranslationKey(error)),
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleChangeEmail = () => {
    setStep('request');
    setCode('');
    setFieldErrors({});
    setBanner(null);
  };

  const headerTitle = isSignup ? t('auth.otp.signupTitle') : t('auth.otp.loginTitle');

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <ScreenHeader title={headerTitle} onBack={onBack} backLabel={t('common.back')} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.intro}>
            <View style={styles.securityPill}>
              <ShieldIcon color={theme.colors.primary} />
              <Text style={styles.securityPillText}>{t('auth.otp.passwordlessBadge')}</Text>
            </View>
            <Text style={styles.subtitle}>
              {step === 'request'
                ? isSignup
                  ? t('auth.otp.signupSubtitle')
                  : t('auth.otp.loginSubtitle')
                : t('auth.otp.verifySubtitle', { email: email.trim() })}
            </Text>
          </View>

          {banner ? (
            <NoticeBanner
              variant={banner.variant}
              message={banner.message}
              testID="email-auth-banner"
            />
          ) : null}

          <Card radius="md" padding="lg" style={styles.formCard}>
            {step === 'request' ? (
              <>
                {isSignup ? (
                  <TextField
                    label={t('auth.signIn.displayNameLabel')}
                    value={displayName}
                    onChangeText={setDisplayName}
                    placeholder={t('auth.signIn.displayNamePlaceholder')}
                    autoCapitalize="words"
                    autoCorrect={false}
                    editable={!isBusy}
                    testID="email-auth-name-input"
                  />
                ) : null}

                <TextField
                  label={t('auth.signIn.emailLabel')}
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  placeholder={t('auth.signIn.emailPlaceholder')}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  error={fieldErrors.email}
                  editable={!isBusy}
                  testID="email-auth-email-input"
                />

                {isSignup ? (
                  <View style={styles.termsSection}>
                    <CheckboxRow
                      checked={termsAccepted}
                      onValueChange={(next) => {
                        setTermsAccepted(next);
                        if (fieldErrors.terms) {
                          setFieldErrors((prev) => ({ ...prev, terms: undefined }));
                        }
                      }}
                      label={t('auth.signIn.acceptTerms')}
                      disabled={isBusy}
                      style={styles.termsCheckboxRow}
                      testID="email-auth-terms-checkbox"
                    />
                    <View style={styles.termsLinksRow}>
                      <Pressable
                        accessibilityRole="link"
                        onPress={() => setLegalDoc('terms')}
                        style={styles.legalLinkButton}
                      >
                        <Text style={styles.termsLinkText}>{t('auth.signIn.termsLink')}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="link"
                        onPress={() => setLegalDoc('privacy')}
                        style={styles.legalLinkButton}
                      >
                        <Text style={styles.termsLinkText}>{t('auth.signIn.privacyLink')}</Text>
                      </Pressable>
                    </View>
                    {fieldErrors.terms ? (
                      <Text style={styles.termsError} testID="email-auth-terms-error">
                        {fieldErrors.terms}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                <Button
                  label={t('auth.otp.sendCodeButton')}
                  variant="primary"
                  fullWidth
                  loading={isBusy}
                  onPress={() => {
                    void handleRequestCode();
                  }}
                  testID="email-auth-send-code"
                />
              </>
            ) : (
              <>
                <TextField
                  label={t('auth.otp.codeLabel')}
                  value={code}
                  onChangeText={(value) => {
                    const digitsOnly = value.replace(/\D/g, '').slice(0, OTP_LENGTH);
                    setCode(digitsOnly);
                    if (fieldErrors.code) {
                      setFieldErrors((prev) => ({ ...prev, code: undefined }));
                    }
                  }}
                  placeholder="000000"
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={OTP_LENGTH}
                  error={fieldErrors.code}
                  editable={!isBusy}
                  inputStyle={styles.otpInput}
                  testID="email-auth-otp-input"
                />

                <Button
                  label={
                    isSignup ? t('auth.otp.confirmSignupButton') : t('auth.otp.confirmLoginButton')
                  }
                  variant="primary"
                  fullWidth
                  loading={isBusy}
                  onPress={() => {
                    void handleVerifyCode();
                  }}
                  testID="email-auth-verify-code"
                />

                <View style={styles.secondaryActions}>
                  <Button
                    label={
                      cooldown > 0
                        ? t('auth.otp.resendCountdown', { seconds: cooldown })
                        : t('auth.otp.resendButton')
                    }
                    variant="ghost"
                    fullWidth
                    disabled={isBusy || cooldown > 0}
                    onPress={() => {
                      void handleRequestCode();
                    }}
                    testID="email-auth-resend"
                  />
                  <Button
                    label={t('auth.otp.changeEmail')}
                    variant="ghost"
                    fullWidth
                    disabled={isBusy}
                    onPress={handleChangeEmail}
                    testID="email-auth-change-email"
                  />
                </View>
              </>
            )}
          </Card>

          {onSwitchMode ? (
            <Pressable
              accessibilityRole="button"
              onPress={onSwitchMode}
              disabled={isBusy}
              style={styles.switchRow}
              testID="email-auth-switch-mode"
            >
              <Text style={styles.switchText}>
                {isSignup ? t('auth.otp.alreadyHaveAccount') : t('auth.otp.noAccountYet')}{' '}
                <Text style={styles.switchLink}>
                  {isSignup ? t('auth.signIn.emailModeLogin') : t('auth.signIn.emailModeSignup')}
                </Text>
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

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
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.lg,
  },
  intro: {
    gap: theme.spacing.sm,
  },
  securityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.primarySoft,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.chip,
    gap: theme.spacing.xs,
  },
  securityPillText: {
    ...theme.typography.caption,
    color: theme.colors.primarySoftForeground,
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
  },
  formCard: {
    gap: theme.spacing.md,
  },
  otpInput: {
    ...theme.typography.sectionTitle,
    letterSpacing: 8,
    textAlign: 'center',
  },
  secondaryActions: {
    gap: theme.spacing.xxs,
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
  switchRow: {
    minHeight: theme.sizes.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xs,
  },
  switchText: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  switchLink: {
    ...theme.typography.label,
    color: theme.colors.link,
  },
});
