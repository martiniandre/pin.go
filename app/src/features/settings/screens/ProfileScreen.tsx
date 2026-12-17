import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SharePetCardModal } from '@/features/pet/components/SharePetCardModal';
import { useRemindersQuery } from '@/features/reminders/hooks/useReminders';
import {
  useContainersQuery,
  useGoalQuery,
  usePetQuery,
} from '@/features/water-log/hooks/useWaterLog';
import { formatVolumeNumber } from '@/features/water-log/utils/formatters';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { normalizeLanguage, setAppLanguage, type SupportedLanguage } from '@/shared/i18n';
import {
  updateAppPreferences,
  useAppPreferences,
  type ThemeModePreference,
} from '@/shared/lib/preferences';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, Card, ListRow, NoticeBanner, SkeletonBlock } from '@/shared/ui';

import { HealthNoticeModal } from '../components/HealthNoticeModal';
import { LoginMethodsModal } from '../components/LoginMethodsModal';
import {
  ContainersEditModal,
  GoalEditModal,
  TimezoneEditModal,
} from '../components/ProfileSettingsModals';
import {
  BellIcon,
  DownloadIcon,
  GlobeIcon,
  InfoCircleIcon,
  LinkIcon,
  LogoutIcon,
  PauseIcon,
  RulerIcon,
  ShareCardIcon,
  SparkleIcon,
  TargetIcon,
  TrashIcon,
  WidgetIcon,
} from '../components/SettingsIcons';
import { formatTimezoneLabel, getUserInitial } from '../utils/formatters';

export interface ProfileScreenProps {
  onNavigateToReminders?: () => void;
  onNavigateToWidgetGuide?: () => void;
  onNavigateToPause?: () => void;
  onNavigateToCosmetics?: () => void;
  onNavigateToPaywall?: () => void;
  onNavigateToDeleteAccount?: () => void;
  onSignedOut?: () => void;
}

interface FeedbackState {
  variant: 'info' | 'warning' | 'error' | 'success';
  title?: string;
  message: string;
  retryTarget?: 'export';
}

/**
 * Screen 14 (Perfil): faithful to Profile.html with health notice (RF-32), free JSON export (RF-04), delete entry, and sign-out.
 */
export function ProfileScreen({
  onNavigateToReminders,
  onNavigateToWidgetGuide,
  onNavigateToPause,
  onNavigateToCosmetics,
  onNavigateToPaywall,
  onNavigateToDeleteAccount,
  onSignedOut,
}: ProfileScreenProps) {
  const { t, i18n } = useTranslation();
  const {
    status,
    user,
    reactivationCanceled,
    hydrationError,
    dismissReactivationNotice,
    retryHydration,
    updateAccountProfile,
    exportAccountData,
    signOut,
  } = useAuth();
  const goalQuery = useGoalQuery();
  const containersQuery = useContainersQuery();
  const remindersQuery = useRemindersQuery();
  const petQuery = usePetQuery();

  const [healthNoticeVisible, setHealthNoticeVisible] = useState(false);
  const [loginMethodsVisible, setLoginMethodsVisible] = useState(false);
  const [shareCardVisible, setShareCardVisible] = useState(false);
  const [goalModalVisible, setGoalModalVisible] = useState(false);
  const [containersModalVisible, setContainersModalVisible] = useState(false);
  const [timezoneModalVisible, setTimezoneModalVisible] = useState(false);
  const [languageModalVisible, setLanguageModalVisible] = useState(false);
  const [appearanceModalVisible, setAppearanceModalVisible] = useState(false);
  const [feedbackPrefsModalVisible, setFeedbackPrefsModalVisible] = useState(false);
  const preferences = useAppPreferences();
  const [isExporting, setIsExporting] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [topFeedback, setTopFeedback] = useState<Omit<FeedbackState, 'retryTarget'> | null>(null);
  const [exportFeedback, setExportFeedback] = useState<FeedbackState | null>(null);

  const isBusy = isExporting || isSigningOut;

  const handleExportData = async () => {
    if (isBusy) {
      return;
    }
    setExportFeedback(null);
    setIsExporting(true);
    try {
      const payload = await exportAccountData();
      await Share.share({
        title: t('profile.export.shareTitle'),
        message: JSON.stringify(payload, null, 2),
      });
      setExportFeedback({
        variant: 'success',
        message: t('profile.export.success'),
      });
    } catch (error) {
      setExportFeedback({
        variant: isNetworkError(error) ? 'warning' : 'error',
        title: t('profile.export.errorTitle'),
        message: t(mapErrorToTranslationKey(error)),
        retryTarget: 'export',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleSignOut = async () => {
    if (isBusy) {
      return;
    }
    setTopFeedback(null);
    setExportFeedback(null);
    setIsSigningOut(true);
    try {
      await signOut();
      onSignedOut?.();
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleUpcomingPress = (featureLabel: string) => {
    setTopFeedback({
      variant: 'info',
      message: t('profile.upcomingFeatureNotice', { feature: featureLabel }),
    });
  };

  if (status === 'loading' && !user) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <View style={styles.loadingContainer} testID="profile-loading-skeleton">
          <Text accessibilityRole="header" style={styles.screenTitle}>
            {t('profile.title')}
          </Text>
          {hydrationError ? (
            <NoticeBanner
              variant={isNetworkError(hydrationError) ? 'warning' : 'error'}
              message={t(mapErrorToTranslationKey(hydrationError))}
              actionLabel={t('common.retry')}
              onAction={() => {
                void retryHydration();
              }}
              testID="profile-hydration-error"
            />
          ) : (
            <>
              <SkeletonBlock
                height={theme.sizes.skeletonCardHeight}
                borderRadius={theme.radii.cardMd}
                accessibilityLabel={t('common.loading')}
              />
              <SkeletonBlock
                height={theme.sizes.skeletonCardHeight}
                borderRadius={theme.radii.cardMd}
              />
              <SkeletonBlock
                height={theme.sizes.skeletonCardHeight}
                borderRadius={theme.radii.cardMd}
              />
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const displayName =
    user?.display_name?.trim() || user?.email || t('profile.defaultUserName');
  const avatarInitial = getUserInitial(user?.display_name, user?.email);
  const timezoneLabel = formatTimezoneLabel(user?.timezone);
  const goalValueLabel = goalQuery.data
    ? `${formatVolumeNumber(goalQuery.data.goal_ml, i18n.language)} ml`
    : t('common.comingSoon');
  const cupPreset = containersQuery.data?.items.find((item) => item.kind === 'cup');
  const bottlePreset = containersQuery.data?.items.find((item) => item.kind === 'bottle');
  const cupVolume = cupPreset?.volume_ml;
  const bottleVolume = bottlePreset?.volume_ml;
  const defaultContainerKind = bottlePreset?.is_default ? 'bottle' : 'cup';
  const containersValueLabel =
    cupVolume !== undefined && bottleVolume !== undefined
      ? t('profile.containersValue', {
          cup: formatVolumeNumber(cupVolume, i18n.language),
          bottle: formatVolumeNumber(bottleVolume, i18n.language),
        })
      : t('common.comingSoon');
  const remindersValueLabel = remindersQuery.data
    ? remindersQuery.data.enabled
      ? t('profile.remindersSummaryCount', {
          count:
            remindersQuery.data.kind === 'fixed'
              ? remindersQuery.data.times.length
              : remindersQuery.data.max_per_day,
        })
      : t('profile.remindersSummaryOff')
    : t('common.comingSoon');

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text accessibilityRole="header" style={styles.screenTitle}>
          {t('profile.title')}
        </Text>

        {reactivationCanceled ? (
          <NoticeBanner
            variant="info"
            title={t('auth.reactivation.title')}
            message={t('auth.reactivation.message')}
            dismissLabel={t('common.understood')}
            onDismiss={dismissReactivationNotice}
            testID="profile-reactivation-banner"
          />
        ) : null}

        {topFeedback ? (
          <NoticeBanner
            variant={topFeedback.variant}
            title={topFeedback.title}
            message={topFeedback.message}
            dismissLabel={t('common.understood')}
            onDismiss={() => setTopFeedback(null)}
            testID="profile-feedback-banner"
          />
        ) : null}

        <Card radius="md" padding="lg" style={styles.userCard} testID="profile-user-card">
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.avatar}
          >
            <Text style={styles.avatarInitial}>{avatarInitial}</Text>
          </View>
          <View style={styles.userInfo}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.userName}>
              {displayName}
            </Text>
            {user?.email ? (
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.userPlan}>
                {user.email}
              </Text>
            ) : null}
          </View>
        </Card>

        <Card radius="md" padding="none">
          <ListRow
            label={t('profile.rows.dailyGoal')}
            leftIcon={<TargetIcon />}
            value={goalValueLabel}
            onPress={() => setGoalModalVisible(true)}
            testID="profile-row-goal"
          />
          <ListRow
            label={t('profile.rows.containers')}
            leftIcon={<RulerIcon />}
            value={containersValueLabel}
            showDivider
            onPress={() => setContainersModalVisible(true)}
            testID="profile-row-containers"
          />
          <ListRow
            label={t('profile.rows.reminders')}
            leftIcon={<BellIcon />}
            value={remindersValueLabel}
            showDivider
            onPress={() => {
              onNavigateToReminders?.();
            }}
            testID="profile-row-reminders"
          />
          <ListRow
            label={t('profile.rows.widgetGuide')}
            leftIcon={<WidgetIcon />}
            showDivider
            onPress={() => {
              onNavigateToWidgetGuide?.();
            }}
            testID="profile-row-widget"
          />
          <ListRow
            label={t('profile.rows.sharePetCard')}
            leftIcon={<ShareCardIcon />}
            showDivider
            onPress={() => setShareCardVisible(true)}
            testID="profile-row-share-card"
          />
          <ListRow
            label={t('profile.rows.pausePet')}
            leftIcon={<PauseIcon />}
            showDivider
            onPress={() => {
              if (onNavigateToPause) {
                onNavigateToPause();
              } else {
                handleUpcomingPress(t('profile.rows.pausePet'));
              }
            }}
            testID="profile-row-pause"
          />
          <ListRow
            label={t('profile.rows.cosmetics')}
            leftIcon={<SparkleIcon />}
            showDivider
            onPress={() => {
              if (onNavigateToCosmetics) {
                onNavigateToCosmetics();
              } else {
                handleUpcomingPress(t('profile.rows.cosmetics'));
              }
            }}
            testID="profile-row-cosmetics"
          />
        </Card>

        <Card radius="md" padding="none" testID="profile-account-card">
          <ListRow
            label={t('profile.rows.loginMethods')}
            leftIcon={<LinkIcon />}
            onPress={() => setLoginMethodsVisible(true)}
            testID="profile-row-login-methods"
          />
          <ListRow
            label={t('profile.rows.timezone')}
            leftIcon={<GlobeIcon />}
            value={timezoneLabel}
            showDivider
            onPress={() => setTimezoneModalVisible(true)}
            testID="profile-row-timezone"
          />
          <ListRow
            label={t('profile.rows.language')}
            leftIcon={<GlobeIcon />}
            value={
              normalizeLanguage(i18n.language) === 'en'
                ? t('profile.languageModal.en')
                : t('profile.languageModal.ptBR')
            }
            showDivider
            onPress={() => setLanguageModalVisible(true)}
            testID="profile-row-language"
          />
          <ListRow
            label={t('profile.rows.appearance')}
            leftIcon={<InfoCircleIcon />}
            value={t(`profile.appearanceModal.${preferences.themeMode}`)}
            showDivider
            onPress={() => setAppearanceModalVisible(true)}
            testID="profile-row-appearance"
          />
          <ListRow
            label={t('profile.rows.soundAndHaptics')}
            leftIcon={<InfoCircleIcon />}
            value={
              preferences.soundEnabled || preferences.hapticsEnabled
                ? t('profile.feedbackPrefsModal.active')
                : t('profile.feedbackPrefsModal.muted')
            }
            showDivider
            onPress={() => setFeedbackPrefsModalVisible(true)}
            testID="profile-row-sound-haptics"
          />
          <ListRow
            label={t('profile.rows.healthNotice')}
            leftIcon={<InfoCircleIcon />}
            showDivider
            accessibilityHint={t('profile.healthNotice.accessibilityHint')}
            onPress={() => setHealthNoticeVisible(true)}
            testID="profile-row-health"
          />
          <ListRow
            label={t('profile.rows.exportData')}
            leftIcon={<DownloadIcon />}
            showDivider
            loading={isExporting}
            disabled={isBusy}
            onPress={() => {
              void handleExportData();
            }}
            testID="profile-row-export"
          />
          <ListRow
            label={t('profile.rows.deleteAccount')}
            leftIcon={<TrashIcon />}
            showDivider
            disabled={isBusy}
            onPress={() => {
              onNavigateToDeleteAccount?.();
            }}
            testID="profile-row-delete"
          />
          <ListRow
            label={t('profile.rows.signOut')}
            leftIcon={<LogoutIcon />}
            showDivider
            loading={isSigningOut}
            disabled={isBusy}
            onPress={() => {
              void handleSignOut();
            }}
            testID="profile-row-signout"
          />
        </Card>

        {exportFeedback ? (
          <NoticeBanner
            variant={exportFeedback.variant}
            title={exportFeedback.title}
            message={exportFeedback.message}
            actionLabel={exportFeedback.retryTarget ? t('common.retry') : undefined}
            onAction={
              exportFeedback.retryTarget
                ? () => {
                    void handleExportData();
                  }
                : undefined
            }
            actionDisabled={isBusy}
            dismissLabel={!exportFeedback.retryTarget ? t('common.understood') : undefined}
            onDismiss={!exportFeedback.retryTarget ? () => setExportFeedback(null) : undefined}
            testID="profile-export-feedback"
          />
        ) : null}
      </ScrollView>

      <HealthNoticeModal
        visible={healthNoticeVisible}
        onClose={() => setHealthNoticeVisible(false)}
      />

      <AppModal
        visible={languageModalVisible}
        title={t('profile.languageModal.title')}
        closeLabel={t('common.close')}
        onClose={() => setLanguageModalVisible(false)}
        testID="language-modal"
      >
        <Text style={styles.languageSubtitle}>{t('profile.languageModal.subtitle')}</Text>
        <View style={styles.languageOptions}>
          {(['pt-BR', 'en'] as SupportedLanguage[]).map((lang) => {
            const selected = normalizeLanguage(i18n.language) === lang;
            return (
              <Button
                key={lang}
                label={
                  lang === 'pt-BR'
                    ? t('profile.languageModal.ptBR')
                    : t('profile.languageModal.en')
                }
                variant={selected ? 'primary' : 'secondary'}
                fullWidth
                onPress={() => {
                  void setAppLanguage(lang).finally(() => {
                    setLanguageModalVisible(false);
                  });
                }}
                testID={`language-option-${lang}`}
              />
            );
          })}
        </View>
      </AppModal>

      <AppModal
        visible={appearanceModalVisible}
        title={t('profile.appearanceModal.title')}
        closeLabel={t('common.close')}
        onClose={() => setAppearanceModalVisible(false)}
        testID="appearance-modal"
      >
        <Text style={styles.languageSubtitle}>{t('profile.appearanceModal.subtitle')}</Text>
        <View style={styles.languageOptions}>
          {(['system', 'light', 'dark'] as ThemeModePreference[]).map((mode) => {
            const selected = preferences.themeMode === mode;
            return (
              <Button
                key={mode}
                label={t(`profile.appearanceModal.${mode}`)}
                variant={selected ? 'primary' : 'secondary'}
                fullWidth
                onPress={() => {
                  updateAppPreferences({ themeMode: mode });
                  setAppearanceModalVisible(false);
                }}
                testID={`appearance-option-${mode}`}
              />
            );
          })}
        </View>
      </AppModal>

      <AppModal
        visible={feedbackPrefsModalVisible}
        title={t('profile.feedbackPrefsModal.title')}
        closeLabel={t('common.close')}
        onClose={() => setFeedbackPrefsModalVisible(false)}
        testID="feedback-prefs-modal"
      >
        <Text style={styles.languageSubtitle}>{t('profile.feedbackPrefsModal.subtitle')}</Text>
        <View style={styles.languageOptions}>
          <Button
            label={
              preferences.hapticsEnabled
                ? t('profile.feedbackPrefsModal.hapticsOn')
                : t('profile.feedbackPrefsModal.hapticsOff')
            }
            variant={preferences.hapticsEnabled ? 'primary' : 'secondary'}
            fullWidth
            onPress={() => {
              updateAppPreferences({ hapticsEnabled: !preferences.hapticsEnabled });
            }}
            testID="toggle-haptics-button"
          />
          <Button
            label={
              preferences.soundEnabled
                ? t('profile.feedbackPrefsModal.soundOn')
                : t('profile.feedbackPrefsModal.soundOff')
            }
            variant={preferences.soundEnabled ? 'primary' : 'secondary'}
            fullWidth
            onPress={() => {
              updateAppPreferences({ soundEnabled: !preferences.soundEnabled });
            }}
            testID="toggle-sound-button"
          />
        </View>
      </AppModal>

      <GoalEditModal
        visible={goalModalVisible}
        initialGoalMl={goalQuery.data?.goal_ml ?? 2000}
        safetyCapMl={goalQuery.data?.safety_cap_ml ?? 4000}
        onClose={() => setGoalModalVisible(false)}
        onSaved={() => {
          setTopFeedback({ variant: 'success', message: t('profile.savedSuccess') });
        }}
      />

      <ContainersEditModal
        visible={containersModalVisible}
        initialCupMl={cupVolume ?? 250}
        initialBottleMl={bottleVolume ?? 500}
        initialDefaultKind={defaultContainerKind}
        onClose={() => setContainersModalVisible(false)}
        onSaved={() => {
          setTopFeedback({ variant: 'success', message: t('profile.savedSuccess') });
        }}
      />

      <TimezoneEditModal
        visible={timezoneModalVisible}
        currentTimezone={user?.timezone ?? 'America/Sao_Paulo'}
        onSelectTimezone={async (tz) => {
          await updateAccountProfile({ timezone: tz });
          setTopFeedback({ variant: 'success', message: t('profile.savedSuccess') });
        }}
        onClose={() => setTimezoneModalVisible(false)}
      />

      <LoginMethodsModal
        visible={loginMethodsVisible}
        onClose={() => setLoginMethodsVisible(false)}
        onLinkedSuccess={() => {
          setTopFeedback({ variant: 'success', message: t('profile.loginMethods.linkedSuccess') });
        }}
      />

      {petQuery.data ? (
        <SharePetCardModal
          visible={shareCardVisible}
          petName={petQuery.data.name}
          petColor={petQuery.data.color}
          petState={petQuery.data.state}
          petScene={petQuery.data.scene}
          petAccessory={petQuery.data.accessory}
          lives={petQuery.data.lives}
          maxLives={petQuery.data.max_lives}
          streak={petQuery.data.streak}
          onClose={() => setShareCardVisible(false)}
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
  loadingContainer: {
    flex: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.md,
  },
  screenTitle: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.mlg,
  },
  avatar: {
    width: theme.sizes.avatarSize,
    height: theme.sizes.avatarSize,
    borderRadius: theme.radii.avatar,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarInitial: {
    ...theme.typography.avatarInitial,
    color: theme.colors.primarySoftForeground,
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
    gap: theme.spacing.xxxs,
  },
  userName: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
    flexShrink: 1,
  },
  userPlan: {
    ...theme.typography.label,
    color: theme.colors.mutedForeground,
  },
  languageSubtitle: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
  },
  languageOptions: {
    gap: theme.spacing.sm,
  },
});
