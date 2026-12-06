import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { mapErrorToTranslationKey } from '@/shared/api/client';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, NoticeBanner, TextField } from '@/shared/ui';

export interface PasswordResetModalProps {
  visible: boolean;
  initialEmail?: string;
  onClose: () => void;
  onResetComplete: (email: string) => void;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Two-step password recovery modal: request one-time code, then set a new password (RF-05).
 */
export function PasswordResetModal({
  visible,
  initialEmail = '',
  onClose,
  onResetComplete,
}: PasswordResetModalProps) {
  const { t } = useTranslation();
  const { requestPasswordReset, confirmPasswordReset } = useAuth();
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [email, setEmail] = useState(initialEmail);
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleClose = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setToken('');
    setNewPassword('');
    setStep('request');
    onClose();
  };

  const handleRequestCode = async () => {
    const trimmed = email.trim();
    if (!SIMPLE_EMAIL_REGEX.test(trimmed)) {
      setErrorMsg(t('auth.signIn.validationEmail'));
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await requestPasswordReset(trimmed);
      setInfoMsg(t('auth.recovery.codeSentNotice'));
      setStep('confirm');
    } catch (error) {
      setErrorMsg(t(mapErrorToTranslationKey(error)));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!token.trim()) {
      setErrorMsg(t('auth.recovery.codeRequired'));
      return;
    }
    if (newPassword.trim().length < 8) {
      setErrorMsg(t('auth.signIn.validationPassword'));
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await confirmPasswordReset({ token: token.trim(), newPassword });
      const targetEmail = email.trim();
      handleClose();
      onResetComplete(targetEmail);
    } catch (error) {
      setErrorMsg(t(mapErrorToTranslationKey(error)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      title={t('auth.recovery.title')}
      closeLabel={t('common.close')}
      onClose={handleClose}
      testID="password-reset-modal"
    >
      <View style={styles.content}>
        {infoMsg ? <NoticeBanner variant="info" message={infoMsg} /> : null}
        {errorMsg ? (
          <NoticeBanner variant="error" message={errorMsg} testID="password-reset-error" />
        ) : null}

        {step === 'request' ? (
          <>
            <TextField
              label={t('auth.signIn.emailLabel')}
              placeholder={t('auth.signIn.emailPlaceholder')}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
              testID="password-reset-email-input"
            />
            <Button
              label={t('auth.recovery.sendCodeButton')}
              variant="primary"
              fullWidth
              loading={busy}
              onPress={() => {
                void handleRequestCode();
              }}
              testID="password-reset-request-submit"
            />
          </>
        ) : (
          <>
            <TextField
              label={t('auth.recovery.codeLabel')}
              placeholder={t('auth.recovery.codePlaceholder')}
              value={token}
              onChangeText={setToken}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
              testID="password-reset-token-input"
            />
            <TextField
              label={t('auth.recovery.newPasswordLabel')}
              placeholder={t('auth.signIn.passwordPlaceholder')}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoCapitalize="none"
              editable={!busy}
              helperText={t('auth.signIn.passwordHelper')}
              testID="password-reset-new-password-input"
            />
            <Button
              label={t('auth.recovery.confirmButton')}
              variant="primary"
              fullWidth
              loading={busy}
              onPress={() => {
                void handleConfirmReset();
              }}
              testID="password-reset-confirm-submit"
            />
          </>
        )}
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: theme.spacing.md,
  },
});
