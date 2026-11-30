import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import type { AccountDeletionResponse } from '@/shared/api/types';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, CheckboxRow, NoticeBanner, ScreenHeader } from '@/shared/ui';

import { DownloadIcon, InfoCircleIcon } from '../components/SettingsIcons';
import { formatScheduledDate } from '../utils/formatters';

export interface DeleteAccountScreenProps {
  onBack?: () => void;
  onNavigateToSignIn?: () => void;
}

interface DeleteFeedbackState {
  variant: 'warning' | 'error' | 'success';
  message: string;
  retryTarget?: 'export' | 'delete';
}

/**
 * Screen 16 (Excluir conta): faithful to DeleteAccount.html with export-before option, destructive checkbox, and 30-day grace confirmation (RF-04, RNF-10).
 */
export function DeleteAccountScreen({
  onBack,
  onNavigateToSignIn,
}: DeleteAccountScreenProps) {
  const { t, i18n } = useTranslation();
  const { status, exportAccountData, deleteAccount } = useAuth();

  const [confirmed, setConfirmed] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<DeleteFeedbackState | null>(null);
  const [deletionResult, setDeletionResult] = useState<AccountDeletionResponse | null>(null);

  const isBusy = isExporting || isDeleting;
  const mustExitToSignIn = deletionResult !== null || status === 'unauthenticated';

  const handleBack = useCallback(() => {
    if (mustExitToSignIn) {
      onNavigateToSignIn?.();
      return;
    }
    onBack?.();
  }, [mustExitToSignIn, onBack, onNavigateToSignIn]);

  useEffect(() => {
    if (!mustExitToSignIn || !onNavigateToSignIn) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onNavigateToSignIn();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [mustExitToSignIn, onNavigateToSignIn]);

  const handleExportBefore = async () => {
    if (isBusy) {
      return;
    }
    setFeedback(null);
    setIsExporting(true);
    try {
      const payload = await exportAccountData();
      await Share.share({
        title: t('profile.export.shareTitle'),
        message: JSON.stringify(payload, null, 2),
      });
      setFeedback({
        variant: 'success',
        message: t('profile.export.success'),
      });
    } catch (error) {
      setFeedback({
        variant: isNetworkError(error) ? 'warning' : 'error',
        message: t(mapErrorToTranslationKey(error)),
        retryTarget: 'export',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!confirmed || isBusy) {
      return;
    }
    setFeedback(null);
    setIsDeleting(true);
    try {
      const result = await deleteAccount();
      setDeletionResult(result);
    } catch (error) {
      setFeedback({
        variant: isNetworkError(error) ? 'warning' : 'error',
        message: t(mapErrorToTranslationKey(error)),
        retryTarget: 'delete',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleRetry = () => {
    if (feedback?.retryTarget === 'export') {
      void handleExportBefore();
      return;
    }
    if (feedback?.retryTarget === 'delete') {
      void handleDeleteAccount();
    }
  };

  if (deletionResult) {
    const scheduledDate = formatScheduledDate(
      deletionResult.deletion_scheduled_for,
      i18n.language,
    );

    return (
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
        <ScreenHeader
          title={t('deleteAccount.done.title')}
          onBack={handleBack}
          backLabel={t('common.back')}
          testID="delete-account-done-header"
        />
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Card radius="md" padding="lg" style={styles.doneCard} testID="delete-account-done">
            <Text style={styles.description}>
              {t('deleteAccount.done.description', {
                days: deletionResult.grace_period_days,
                date: scheduledDate,
              })}
            </Text>
            <NoticeBanner
              variant="info"
              icon={<InfoCircleIcon size={theme.sizes.iconBody} />}
              message={t('deleteAccount.done.reclaimHint')}
            />
          </Card>

          <View style={styles.spacer} />

          <Button
            label={t('deleteAccount.done.backToSignIn')}
            variant="primary"
            fullWidth
            onPress={() => {
              onNavigateToSignIn?.();
            }}
            testID="delete-account-back-signin"
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.safeArea}>
      <ScreenHeader
        title={t('deleteAccount.title')}
        onBack={handleBack}
        backLabel={t('common.back')}
        backDisabled={isDeleting}
        testID="delete-account-header"
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.description}>{t('deleteAccount.description')}</Text>

        <Card radius="sm" padding="lg" style={styles.noticeCard}>
          <View style={styles.noticeRow}>
            <View style={styles.noticeIcon}>
              <InfoCircleIcon size={theme.sizes.iconBody} />
            </View>
            <Text style={styles.noticeText}>{t('deleteAccount.notices.gracePeriod')}</Text>
          </View>
          <View style={styles.noticeRow}>
            <View style={styles.noticeIcon}>
              <InfoCircleIcon size={theme.sizes.iconBody} />
            </View>
            <Text style={styles.noticeText}>
              {t('deleteAccount.notices.subscriptionCanceled')}
            </Text>
          </View>
          <View style={styles.noticeRow}>
            <View style={styles.noticeIcon}>
              <InfoCircleIcon size={theme.sizes.iconBody} />
            </View>
            <Text style={styles.noticeText}>{t('deleteAccount.notices.fiscalReceipts')}</Text>
          </View>
        </Card>

        <Button
          label={t('deleteAccount.exportBefore')}
          variant="secondary"
          fullWidth
          loading={isExporting}
          disabled={isBusy}
          leftIcon={
            <DownloadIcon
              color={isBusy ? theme.colors.disabledForeground : theme.colors.foreground}
            />
          }
          onPress={() => {
            void handleExportBefore();
          }}
          testID="delete-account-export-button"
        />

        {feedback ? (
          <NoticeBanner
            variant={feedback.variant}
            message={feedback.message}
            actionLabel={feedback.retryTarget ? t('common.retry') : undefined}
            onAction={feedback.retryTarget ? handleRetry : undefined}
            actionDisabled={isBusy}
            testID="delete-account-feedback"
          />
        ) : null}

        <View style={styles.spacer} />

        <View style={styles.footerBlock}>
          <CheckboxRow
            checked={confirmed}
            onValueChange={setConfirmed}
            disabled={isDeleting}
            tone="destructive"
            label={t('deleteAccount.confirmCheckbox')}
            testID="delete-account-checkbox"
          />

          <Button
            label={t('deleteAccount.submit')}
            variant="destructive"
            fullWidth
            disabled={!confirmed || isBusy}
            loading={isDeleting}
            onPress={() => {
              void handleDeleteAccount();
            }}
            testID="delete-account-submit"
          />
        </View>
      </ScrollView>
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
    paddingTop: theme.spacing.xs,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.mlg,
  },
  description: {
    ...theme.typography.body,
    color: theme.colors.foreground,
  },
  noticeCard: {
    gap: theme.spacing.smd,
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.smd,
  },
  noticeIcon: {
    paddingTop: theme.spacing.xxxs,
    flexShrink: 0,
  },
  noticeText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.foreground,
    flex: 1,
    flexShrink: 1,
  },
  spacer: {
    flex: 1,
  },
  footerBlock: {
    gap: theme.spacing.sm,
  },
  doneCard: {
    gap: theme.spacing.md,
  },
});
