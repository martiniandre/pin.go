import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, NoticeBanner, TextField } from '@/shared/ui';

export interface VerifyEmailModalProps {
  visible: boolean;
  onClose: () => void;
  onVerified: () => void;
}

/**
 * Allows users who signed up with email to confirm their verification token inside Profile.
 */
export function VerifyEmailModal({
  visible,
  onClose,
  onVerified,
}: VerifyEmailModalProps) {
  const { t } = useTranslation();
  const { verifyEmail } = useAuth();

  const [token, setToken] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<{
    message: string;
    isOffline: boolean;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }
    setFieldError(undefined);
    setSubmitError(null);
    onClose();
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    if (!token.trim()) {
      setFieldError(t('profile.verifyTokenRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      await verifyEmail(token);
      setToken('');
      setFieldError(undefined);
      onVerified();
    } catch (error) {
      setSubmitError({
        message: t(mapErrorToTranslationKey(error)),
        isOffline: isNetworkError(error),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppModal
      visible={visible}
      title={t('profile.verifyModalTitle')}
      onClose={handleClose}
      closeLabel={t('common.cancel')}
      testID="verify-email-modal"
      footer={
        <View style={styles.footer}>
          <Button
            label={t('profile.verifySubmit')}
            variant="primary"
            fullWidth
            loading={isSubmitting}
            onPress={() => {
              void handleSubmit();
            }}
            testID="verify-email-submit"
          />
          <Button
            label={t('common.cancel')}
            variant="secondary"
            fullWidth
            disabled={isSubmitting}
            onPress={handleClose}
            testID="verify-email-cancel"
          />
        </View>
      }
    >
      <TextField
        label={t('profile.verifyTokenLabel')}
        placeholder={t('profile.verifyTokenPlaceholder')}
        value={token}
        onChangeText={(text) => {
          setToken(text);
          if (fieldError) {
            setFieldError(undefined);
          }
        }}
        editable={!isSubmitting}
        autoCapitalize="none"
        autoCorrect={false}
        error={fieldError}
        testID="verify-email-input"
      />

      {submitError ? (
        <NoticeBanner
          variant={submitError.isOffline ? 'warning' : 'error'}
          message={submitError.message}
          actionLabel={t('common.retry')}
          onAction={() => {
            void handleSubmit();
          }}
          actionDisabled={isSubmitting}
          testID="verify-email-error"
        />
      ) : null}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: theme.spacing.sm,
  },
});
