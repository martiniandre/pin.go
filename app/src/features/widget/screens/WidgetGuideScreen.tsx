import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PetDrop } from '@/features/pet/components/PetDrop';
import {
  useContainersQuery,
  useCreateWaterLogMutation,
  usePetQuery,
} from '@/features/water-log/hooks/useWaterLog';
import { formatVolumeNumber } from '@/features/water-log/utils/formatters';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, NoticeBanner, ProgressBar, ScreenHeader } from '@/shared/ui';

export interface WidgetGuideScreenProps {
  onBack?: () => void;
}

/**
 * Screen 9 (Widget na tela inicial): interactive preview faithful to Widget.html (RF-25, RF-26).
 */
export function WidgetGuideScreen({ onBack }: WidgetGuideScreenProps) {
  const { t, i18n } = useTranslation();
  const petQuery = usePetQuery();
  const containersQuery = useContainersQuery();
  const createLog = useCreateWaterLogMutation();
  const [loggedBanner, setLoggedBanner] = useState<string | null>(null);

  const pet = petQuery.data;
  const cupMl = containersQuery.data?.items.find((item) => item.kind === 'cup')?.volume_ml ?? 250;
  const bottleMl =
    containersQuery.data?.items.find((item) => item.kind === 'bottle')?.volume_ml ?? 500;

  const petName = pet?.name ?? 'Pingo';
  const petColor = pet?.color ?? 'blue';
  const petState = pet?.state ?? 'happy';
  const totalMl = pet?.today.total_ml ?? 0;
  const goalMl = pet?.today.goal_ml ?? 2000;
  const lives = pet?.lives ?? 2;
  const maxLives = pet?.max_lives ?? 4;
  const percent = goalMl > 0 ? Math.min(100, Math.round((totalMl / goalMl) * 100)) : 0;

  const handleWidgetTap = async (container: 'cup' | 'bottle') => {
    const volume = container === 'cup' ? cupMl : bottleMl;
    await createLog.logWater({
      volume_ml: volume,
      container,
      drink: 'water',
      source: 'widget',
    });
    setLoggedBanner(t('widget.tapConfirmed', { volume: formatVolumeNumber(volume, i18n.language) }));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader title={t('widget.title')} onBack={onBack} backLabel={t('common.back')} />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {loggedBanner ? (
          <NoticeBanner
            variant="success"
            message={loggedBanner}
            dismissLabel={t('common.understood')}
            onDismiss={() => setLoggedBanner(null)}
            testID="widget-logged-banner"
          />
        ) : null}

        <Text style={styles.sectionTitle}>{t('widget.mediumPreviewTitle')}</Text>
        <Card
          radius="default"
          padding="lg"
          style={styles.mediumWidget}
          testID="widget-medium-preview"
        >
          <View style={styles.mediumHeader}>
            <View style={styles.mediumPetBox}>
              <PetDrop
                state={petState}
                color={petColor}
                name={petName}
                size={theme.sizes.avatarSize}
                reduceMotion
              />
            </View>
            <View style={styles.mediumMeta}>
              <Text style={styles.widgetHeaderLabel}>
                {`${petName.toUpperCase()} · ${t(`pet.stateChip.${petState}`).toUpperCase()}`}
              </Text>
              <Text style={styles.widgetVolume}>
                {`${formatVolumeNumber(totalMl, i18n.language)} ml`}
              </Text>
              <Text style={styles.widgetSubmeta}>
                {t('widget.goalAndLives', {
                  goal: formatVolumeNumber(goalMl, i18n.language),
                  lives,
                  maxLives,
                })}
              </Text>
              <ProgressBar value={totalMl} max={goalMl} accessibilityLabel={t('home.progressLabel')} />
            </View>
          </View>
          <View style={styles.widgetActionsRow}>
            <Button
              label={`+ ${t('profile.containersModal.cupOption')} ${cupMl} ml`}
              variant="primary"
              style={styles.widgetActionBtn}
              disabled={createLog.isPending}
              onPress={() => {
                void handleWidgetTap('cup');
              }}
              testID="widget-preview-cup"
            />
            <Button
              label={`+ ${t('profile.containersModal.bottleOption')}`}
              variant="secondary"
              style={styles.widgetActionBtn}
              disabled={createLog.isPending}
              onPress={() => {
                void handleWidgetTap('bottle');
              }}
              testID="widget-preview-bottle"
            />
          </View>
        </Card>

        <Text style={styles.sectionTitle}>{t('widget.smallPreviewTitle')}</Text>
        <Card
          radius="default"
          padding="lg"
          style={styles.smallWidget}
          testID="widget-small-preview"
        >
          <PetDrop
            state={petState}
            color={petColor}
            name={petName}
            size={theme.sizes.avatarSize}
            reduceMotion
          />
          <Text style={styles.smallPercent}>{t('widget.percentOfGoal', { percent })}</Text>
          <Button
            label={`+ ${t('profile.containersModal.cupOption')}`}
            variant="primary"
            disabled={createLog.isPending}
            onPress={() => {
              void handleWidgetTap('cup');
            }}
            testID="widget-small-cup"
          />
        </Card>

        <Card radius="sm" padding="lg" style={styles.infoCard}>
          <Text style={styles.infoTitle}>{t('widget.guideTitle')}</Text>
          <Text style={styles.infoBody}>{t('widget.guideBody')}</Text>
          <Text style={styles.infoTitle}>{t('widget.shortcutTitle')}</Text>
          <Text style={styles.infoBody}>{t('widget.shortcutBody')}</Text>
        </Card>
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
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingBottom: theme.spacing.safeBottom,
    gap: theme.spacing.md,
  },
  sectionTitle: {
    ...theme.typography.label,
    color: theme.colors.mutedForeground,
  },
  mediumWidget: {
    gap: theme.spacing.md,
  },
  mediumHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  mediumPetBox: {
    width: theme.sizes.logButtonMinHeight,
    height: theme.sizes.logButtonMinHeight,
    borderRadius: theme.radii.cardSm,
    backgroundColor: theme.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediumMeta: {
    flex: 1,
    gap: theme.spacing.xxs,
  },
  widgetHeaderLabel: {
    ...theme.typography.step,
    color: theme.colors.mutedForeground,
  },
  widgetVolume: {
    ...theme.typography.sectionTitle,
    color: theme.colors.foreground,
  },
  widgetSubmeta: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  widgetActionsRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  widgetActionBtn: {
    flex: 1,
  },
  smallWidget: {
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  smallPercent: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  infoCard: {
    gap: theme.spacing.xs,
  },
  infoTitle: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  infoBody: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
});
