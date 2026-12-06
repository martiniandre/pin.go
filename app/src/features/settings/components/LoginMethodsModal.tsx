import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { mapErrorToTranslationKey } from '@/shared/api/client';
import type { AuthMethodName } from '@/shared/api/types';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, Chip, NoticeBanner, TextField } from '@/shared/ui';

export interface LoginMethodsModalProps {
  visible: boolean;
  onClose: () => void;
  onLinkedSuccess: () => void;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Allows linking an additional login method (email+password, Google, or Apple) for account recovery (RF-05).
 */
export function LoginMethodsModal({
  visible,
  onClose,
  onLinkedSuccess,
}: LoginMethodsModalProps) {
  const { t } = useTranslation();
  const { user, getLinkedAuthMethods, linkEmailPassword, linkGoogleAccount, linkAppleAccount } =
    useAuth();
  const [methods, setMethods] = useState<AuthMethodName[]>(
    user?.auth_provider ? [user.auth_provider] : [],
  );
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      return;
    }
    let active = true;
    void getLinkedAuthMethods()
      .then((res) => {
        if (active) {
          setMethods(res.methods);
        }
      })
      .catch(() => {
        if (active && user?.auth_provider) {
          setMethods([user.auth_provider]);
        }
      });
    return () => {
      active = false;
    };
  }, [visible, getLinkedAuthMethods, user?.auth_provider]);

  const handleClose = () => {
    setErrorMsg(null);
    setShowEmailForm(false);
    setPassword('');
    onClose();
  };

  const handleLinkEmail = async () => {
    const trimmed = email.trim();
    if (!SIMPLE_EMAIL_REGEX.test(trimmed)) {
      setErrorMsg(t('auth.signIn.validationEmail'));
      return;
    }
    if (password.trim().length < 8) {
      setErrorMsg(t('auth.signIn.validationPassword'));
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await linkEmailPassword({ email: trimmed, password });
      setMethods(res.methods);
      setShowEmailForm(false);
      setPassword('');
      onLinkedSuccess();
    } catch (error) {
      setErrorMsg(t(mapErrorToTranslationKey(error)));
    } finally {
      setBusy(false);
    }
  };

  const handleLinkOAuth = async (provider: 'google' | 'apple') => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = provider === 'google' ? await linkGoogleAccount() : await linkAppleAccount();
      setMethods(res.methods);
      onLinkedSuccess();
    } catch (error) {
      setErrorMsg(t(mapErrorToTranslationKey(error)));
    } finally {
      setBusy(false);
    }
  };

  const hasEmail = methods.includes('email');
  const hasGoogle = methods.includes('google');
  const hasApple = methods.includes('apple');

  return (
    <AppModal
      visible={visible}
      title={t('profile.loginMethods.title')}
      closeLabel={t('common.close')}
      onClose={handleClose}
      testID="login-methods-modal"
    >
      <View style={styles.content}>
        <Text style={styles.subtitle}>{t('profile.loginMethods.subtitle')}</Text>

        {errorMsg ? (
          <NoticeBanner variant="error" message={errorMsg} testID="login-methods-error" />
        ) : null}

        <View style={styles.chipsRow}>
          {methods.map((method) => (
            <Chip
              key={method}
              label={t(`profile.loginMethods.provider.${method}`)}
              variant="success"
              selected
              testID={`linked-method-${method}`}
            />
          ))}
        </View>

        {!hasEmail ? (
          showEmailForm ? (
            <View style={styles.emailForm}>
              <TextField
                label={t('auth.signIn.emailLabel')}
                placeholder={t('auth.signIn.emailPlaceholder')}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!busy}
                testID="link-email-input"
              />
              <TextField
                label={t('auth.signIn.passwordLabel')}
                placeholder={t('auth.signIn.passwordPlaceholder')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                editable={!busy}
                helperText={t('auth.signIn.passwordHelper')}
                testID="link-password-input"
              />
              <Button
                label={t('profile.loginMethods.saveEmailButton')}
                variant="primary"
                fullWidth
                loading={busy}
                onPress={() => {
                  void handleLinkEmail();
                }}
                testID="link-email-submit"
              />
            </View>
          ) : (
            <Button
              label={t('profile.loginMethods.linkEmailButton')}
              variant="secondary"
              fullWidth
              disabled={busy}
              onPress={() => setShowEmailForm(true)}
              testID="link-email-open"
            />
          )
        ) : null}

        {!hasGoogle ? (
          <Button
            label={t('profile.loginMethods.linkGoogleButton')}
            variant="secondary"
            fullWidth
            loading={busy}
            onPress={() => {
              void handleLinkOAuth('google');
            }}
            testID="link-google-button"
          />
        ) : null}

        {!hasApple && Platform.OS === 'ios' ? (
          <Button
            label={t('profile.loginMethods.linkAppleButton')}
            variant="secondary"
            fullWidth
            loading={busy}
            onPress={() => {
              void handleLinkOAuth('apple');
            }}
            testID="link-apple-button"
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
  subtitle: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  emailForm: {
    gap: theme.spacing.sm,
  },
});
