import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import {
  useUpdateContainersMutation,
  useUpdateGoalMutation,
} from '@/features/water-log/hooks/useWaterLog';
import { formatVolumeNumber } from '@/features/water-log/utils/formatters';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, Chip, NoticeBanner, TextField } from '@/shared/ui';

import { formatTimezoneLabel } from '../utils/formatters';

type PresetContainerKind = 'cup' | 'bottle';

const GOAL_STEP_ML = 250;
const GOAL_MIN_ML = 500;
const GOAL_MAX_ML = 4000;
const CONTAINER_MIN_ML = 50;
const CONTAINER_MAX_ML = 2000;

export const COMMON_TIMEZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Fortaleza',
  'America/Belem',
  'America/Rio_Branco',
  'America/New_York',
  'Europe/Lisbon',
  'UTC',
] as const;

export interface GoalEditModalProps {
  visible: boolean;
  initialGoalMl: number;
  safetyCapMl: number;
  onClose: () => void;
  onSaved: () => void;
}

function GoalEditForm({
  initialGoalMl,
  safetyCapMl,
  onClose,
  onSaved,
}: Omit<GoalEditModalProps, 'visible'>) {
  const { t, i18n } = useTranslation();
  const updateGoal = useUpdateGoalMutation();
  const [goalMl, setGoalMl] = useState(initialGoalMl);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cap = Math.min(safetyCapMl || GOAL_MAX_ML, GOAL_MAX_ML);

  const handleSave = async () => {
    setErrorMessage(null);
    try {
      await updateGoal.mutateAsync({ goal_ml: goalMl });
      onSaved();
      onClose();
    } catch (error) {
      setErrorMessage(t(mapErrorToTranslationKey(error)));
    }
  };

  return (
    <View style={styles.modalBody}>
      <Text style={styles.subtitle}>{t('profile.goalModal.subtitle')}</Text>

      {errorMessage ? (
        <NoticeBanner variant="error" message={errorMessage} testID="profile-goal-error" />
      ) : null}

      <View style={styles.stepperRow}>
        <Button
          label="-250"
          variant="secondary"
          disabled={goalMl <= GOAL_MIN_ML || updateGoal.isPending}
          onPress={() => setGoalMl((prev) => Math.max(GOAL_MIN_ML, prev - GOAL_STEP_ML))}
          accessibilityLabel={t('onboarding.goal.decreaseLabel')}
          style={styles.stepBtn}
          testID="profile-goal-decrease"
        />
        <Text accessibilityLiveRegion="polite" style={styles.goalValue} testID="profile-goal-val">
          {`${formatVolumeNumber(goalMl, i18n.language)} ml`}
        </Text>
        <Button
          label="+250"
          variant="secondary"
          disabled={goalMl >= cap || updateGoal.isPending}
          onPress={() => setGoalMl((prev) => Math.min(cap, prev + GOAL_STEP_ML))}
          accessibilityLabel={t('onboarding.goal.increaseLabel')}
          style={styles.stepBtn}
          testID="profile-goal-increase"
        />
      </View>

      <Button
        label={t('profile.saveButton')}
        variant="primary"
        loading={updateGoal.isPending}
        onPress={() => {
          void handleSave();
        }}
        testID="profile-goal-save"
      />
    </View>
  );
}

export function GoalEditModal({
  visible,
  initialGoalMl,
  safetyCapMl,
  onClose,
  onSaved,
}: GoalEditModalProps) {
  const { t } = useTranslation();

  return (
    <AppModal
      visible={visible}
      title={t('profile.goalModal.title')}
      closeLabel={t('common.close')}
      onClose={onClose}
      testID="profile-goal-modal"
    >
      {visible ? (
        <GoalEditForm
          initialGoalMl={initialGoalMl}
          safetyCapMl={safetyCapMl}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </AppModal>
  );
}

export interface ContainersEditModalProps {
  visible: boolean;
  initialCupMl: number;
  initialBottleMl: number;
  initialDefaultKind: PresetContainerKind;
  onClose: () => void;
  onSaved: () => void;
}

function ContainersEditForm({
  initialCupMl,
  initialBottleMl,
  initialDefaultKind,
  onClose,
  onSaved,
}: Omit<ContainersEditModalProps, 'visible'>) {
  const { t } = useTranslation();
  const updateContainers = useUpdateContainersMutation();
  const [cupText, setCupText] = useState(String(initialCupMl));
  const [bottleText, setBottleText] = useState(String(initialBottleMl));
  const [defaultKind, setDefaultKind] = useState<PresetContainerKind>(initialDefaultKind);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSave = async () => {
    const cupMl = Number.parseInt(cupText.trim(), 10);
    const bottleMl = Number.parseInt(bottleText.trim(), 10);
    if (
      Number.isNaN(cupMl) ||
      Number.isNaN(bottleMl) ||
      cupMl < CONTAINER_MIN_ML ||
      cupMl > CONTAINER_MAX_ML ||
      bottleMl < CONTAINER_MIN_ML ||
      bottleMl > CONTAINER_MAX_ML
    ) {
      setErrorMessage(t('profile.containersModal.invalidRange'));
      return;
    }

    setErrorMessage(null);
    try {
      await updateContainers.mutateAsync({
        items: [
          { kind: 'cup', volume_ml: cupMl, is_default: defaultKind === 'cup' },
          { kind: 'bottle', volume_ml: bottleMl, is_default: defaultKind === 'bottle' },
        ],
      });
      onSaved();
      onClose();
    } catch (error) {
      setErrorMessage(t(mapErrorToTranslationKey(error)));
    }
  };

  return (
    <View style={styles.modalBody}>
      {errorMessage ? (
        <NoticeBanner variant="error" message={errorMessage} testID="profile-containers-error" />
      ) : null}

      <TextField
        label={t('profile.containersModal.cupLabel')}
        value={cupText}
        onChangeText={setCupText}
        keyboardType="number-pad"
        testID="profile-cup-input"
      />
      <TextField
        label={t('profile.containersModal.bottleLabel')}
        value={bottleText}
        onChangeText={setBottleText}
        keyboardType="number-pad"
        testID="profile-bottle-input"
      />

      <Text style={styles.fieldLabel}>{t('profile.containersModal.defaultLabel')}</Text>
      <View style={styles.chipRow}>
        <Chip
          label={t('profile.containersModal.cupOption')}
          selected={defaultKind === 'cup'}
          onPress={() => setDefaultKind('cup')}
          testID="profile-default-cup"
        />
        <Chip
          label={t('profile.containersModal.bottleOption')}
          selected={defaultKind === 'bottle'}
          onPress={() => setDefaultKind('bottle')}
          testID="profile-default-bottle"
        />
      </View>

      <Button
        label={t('profile.saveButton')}
        variant="primary"
        loading={updateContainers.isPending}
        onPress={() => {
          void handleSave();
        }}
        testID="profile-containers-save"
      />
    </View>
  );
}

export function ContainersEditModal({
  visible,
  initialCupMl,
  initialBottleMl,
  initialDefaultKind,
  onClose,
  onSaved,
}: ContainersEditModalProps) {
  const { t } = useTranslation();

  return (
    <AppModal
      visible={visible}
      title={t('profile.containersModal.title')}
      closeLabel={t('common.close')}
      onClose={onClose}
      testID="profile-containers-modal"
    >
      {visible ? (
        <ContainersEditForm
          initialCupMl={initialCupMl}
          initialBottleMl={initialBottleMl}
          initialDefaultKind={initialDefaultKind}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </AppModal>
  );
}

export interface TimezoneEditModalProps {
  visible: boolean;
  currentTimezone: string;
  onSelectTimezone: (timezone: string) => Promise<void>;
  onClose: () => void;
}

function TimezoneEditForm({
  currentTimezone,
  onSelectTimezone,
  onClose,
}: Omit<TimezoneEditModalProps, 'visible'>) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSelect = async (tz: string) => {
    if (saving) {
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      await onSelectTimezone(tz);
      onClose();
    } catch (error) {
      setErrorMessage(
        t(isNetworkError(error) ? 'errors.NETWORK_ERROR' : mapErrorToTranslationKey(error)),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.modalBody}>
      <Text style={styles.subtitle}>{t('profile.timezoneModal.subtitle')}</Text>
      {errorMessage ? (
        <NoticeBanner variant="error" message={errorMessage} testID="profile-timezone-error" />
      ) : null}
      <View style={styles.tzList}>
        {COMMON_TIMEZONES.map((tz) => (
          <Button
            key={tz}
            label={`${formatTimezoneLabel(tz)} (${tz})`}
            variant={currentTimezone === tz ? 'primary' : 'secondary'}
            disabled={saving}
            onPress={() => {
              void handleSelect(tz);
            }}
            testID={`profile-tz-${tz}`}
          />
        ))}
      </View>
    </View>
  );
}

export function TimezoneEditModal({
  visible,
  currentTimezone,
  onSelectTimezone,
  onClose,
}: TimezoneEditModalProps) {
  const { t } = useTranslation();

  return (
    <AppModal
      visible={visible}
      title={t('profile.timezoneModal.title')}
      closeLabel={t('common.close')}
      onClose={onClose}
      testID="profile-timezone-modal"
    >
      {visible ? (
        <TimezoneEditForm
          currentTimezone={currentTimezone}
          onSelectTimezone={onSelectTimezone}
          onClose={onClose}
        />
      ) : null}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  modalBody: {
    gap: theme.spacing.md,
  },
  subtitle: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  stepBtn: {
    width: undefined,
    minWidth: theme.sizes.minTouchTarget,
    paddingHorizontal: theme.spacing.md,
  },
  goalValue: {
    ...theme.typography.sectionTitle,
    color: theme.colors.foreground,
  },
  fieldLabel: {
    ...theme.typography.label,
    color: theme.colors.foreground,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  tzList: {
    gap: theme.spacing.sm,
  },
});
