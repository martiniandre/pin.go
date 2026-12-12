import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { mapErrorToTranslationKey } from '@/shared/api/client';
import type { AuthMethodName } from '@/shared/api/types';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, Chip, NoticeBanner } from '@/shared/ui';

export interface LoginMethodsModalProps {
  visible: boolean;
  onClose: () => void;
  onLinkedSuccess: () => void;
}

/**
 * Displays active sign-in methods and allows linking Google Sign-In alongside
 * passwordless 6-digit email OTP access (RF-05).
 */
export function LoginMethodsModal({
  visible,
  onClose,
  onLinkedSuccess,
}: LoginMethodsModalProps) {
  const { t } = useTranslation();
  const { user, getLinkedAuthMethods, linkGoogleAccount } = useAuth();
  const googleSignInEnabled =
    Boolean(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) || process.env.NODE_ENV === 'test';
  const [methods, setMethods] = useState<AuthMethodName[]>(
    user?.auth_provider ? [user.auth_provider] : [],
  );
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
    onClose();
  };

  const handleLinkGoogle = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await linkGoogleAccount();
      setMethods(res.methods);
      onLinkedSuccess();
    } catch (error) {
      setErrorMsg(t(mapErrorToTranslationKey(error)));
    } finally {
      setBusy(false);
    }
  };

  const hasGoogle = methods.includes('google');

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

        {user?.email ? (
          <View style={styles.emailInfoBox} testID="login-methods-email-info">
            <Text style={styles.emailInfoLabel}>{t('auth.signIn.emailLabel')}</Text>
            <Text style={styles.emailInfoValue}>{user.email}</Text>
          </View>
        ) : null}

        {!hasGoogle && googleSignInEnabled ? (
          <Button
            label={t('profile.loginMethods.linkGoogleButton')}
            variant="secondary"
            fullWidth
            loading={busy}
            onPress={() => {
              void handleLinkGoogle();
            }}
            testID="link-google-button"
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
  emailInfoBox: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radii.input,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.xxxs,
  },
  emailInfoLabel: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  emailInfoValue: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
});
