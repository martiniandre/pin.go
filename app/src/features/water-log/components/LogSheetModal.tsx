import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import type { ContainerKind, DrinkKind } from '@/shared/api/types';
import { theme } from '@/shared/theme/tokens';
import { Button, Chip, IconButton } from '@/shared/ui';

import {
  addCustomPreset,
  getCustomPresets,
  removeCustomPreset,
  type CustomPreset,
} from '../lib/customPresets';
import { formatTimeHHmm, formatVolumeNumber } from '../utils/formatters';

import {
  CloseIcon,
  CoffeeDrinkIcon,
  JuiceDrinkIcon,
  MinusIcon,
  PlusIcon,
  StateCheckIcon,
  TeaDrinkIcon,
  WaterDrinkIcon,
} from './WaterIcons';

export type LogWhenOption = 'now' | 'earlier' | 'yesterday';

export interface LogSheetSubmitPayload {
  volume_ml: number;
  container: ContainerKind;
  drink: DrinkKind;
  logged_at: string;
  isToday: boolean;
}

export interface LogSheetModalProps {
  visible: boolean;
  defaultVolumeMl?: number;
  fixedDate?: string | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: LogSheetSubmitPayload) => void;
}

const VOLUME_OPTIONS = [150, 200, 250, 300, 500, 750] as const;
const DRINK_OPTIONS: readonly DrinkKind[] = ['water', 'tea', 'coffee', 'juice'];
const EARLIER_STEP_MINUTES = 30;

function getMinutesSinceMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

function buildDateWithMinutes(baseDate: Date, totalMinutes: number): Date {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const result = new Date(baseDate.getTime());
  result.setHours(Math.floor(clamped / 60), clamped % 60, 0, 0);
  return result;
}

function buildYesterdayDate(now: Date): Date {
  const yesterday = new Date(now.getTime());
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setSeconds(0, 0);
  return yesterday;
}

function renderDrinkIcon(drink: DrinkKind, selected: boolean) {
  const color = selected ? theme.colors.primarySoftForeground : theme.colors.foreground;
  switch (drink) {
    case 'tea':
      return <TeaDrinkIcon color={color} />;
    case 'coffee':
      return <CoffeeDrinkIcon color={color} />;
    case 'juice':
      return <JuiceDrinkIcon color={color} />;
    case 'water':
    default:
      return <WaterDrinkIcon color={color} />;
  }
}

/**
 * Screen 8 (Outra quantidade): bottom sheet for custom volume, today/yesterday timestamp, and beverage type (RF-21, RF-23, RF-28).
 */
export function LogSheetModal({
  visible,
  defaultVolumeMl = 250,
  fixedDate = null,
  isSubmitting = false,
  onClose,
  onSubmit,
}: LogSheetModalProps) {
  const { t, i18n } = useTranslation();

  const initialVolume = (VOLUME_OPTIONS as readonly number[]).includes(defaultVolumeMl)
    ? defaultVolumeMl
    : 250;

  const [selectedVolume, setSelectedVolume] = useState<number>(initialVolume);
  const [selectedWhen, setSelectedWhen] = useState<LogWhenOption>('now');
  const [selectedDrink, setSelectedDrink] = useState<DrinkKind>('water');
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>(() => getCustomPresets());
  const [addingPreset, setAddingPreset] = useState(false);
  const [newPresetLabel, setNewPresetLabel] = useState('');
  const [newPresetVolume, setNewPresetVolume] = useState('');
  const [referenceNow, setReferenceNow] = useState<Date>(() => new Date());
  const [earlierMinutes, setEarlierMinutes] = useState<number>(() => {
    const nowMinutes = getMinutesSinceMidnight(new Date());
    return Math.max(0, nowMinutes - EARLIER_STEP_MINUTES);
  });
  const wasVisibleRef = useRef(visible);

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;

    if (!justOpened) {
      return;
    }

    const nextInitialVolume = (VOLUME_OPTIONS as readonly number[]).includes(defaultVolumeMl)
      ? defaultVolumeMl
      : 250;
    const now = new Date();
    const nowMinutes = getMinutesSinceMidnight(now);

    setSelectedVolume(nextInitialVolume);
    setSelectedWhen('now');
    setSelectedDrink('water');
    setCustomPresets(getCustomPresets());
    setAddingPreset(false);
    setNewPresetLabel('');
    setNewPresetVolume('');
    setReferenceNow(now);
    setEarlierMinutes(Math.max(0, nowMinutes - EARLIER_STEP_MINUTES));
  }, [defaultVolumeMl, visible]);

  const maxEarlierMinutes = getMinutesSinceMidnight(referenceNow);
  const clampedEarlierMinutes = Math.max(0, Math.min(maxEarlierMinutes, earlierMinutes));

  const earlierPreviewDate = useMemo(
    () => buildDateWithMinutes(referenceNow, clampedEarlierMinutes),
    [clampedEarlierMinutes, referenceNow],
  );
  const yesterdayPreviewDate = useMemo(
    () => buildYesterdayDate(referenceNow),
    [referenceNow],
  );

  const handleSelectWhen = (when: LogWhenOption) => {
    const currentNow = new Date();
    setReferenceNow(currentNow);
    setSelectedWhen(when);
    if (when === 'earlier') {
      const currentMinutes = getMinutesSinceMidnight(currentNow);
      setEarlierMinutes(Math.max(0, currentMinutes - EARLIER_STEP_MINUTES));
    }
  };

  const handleAdjustEarlier = (deltaMinutes: number) => {
    const maxNow = getMinutesSinceMidnight(new Date());
    setEarlierMinutes((prev) => Math.max(0, Math.min(maxNow, prev + deltaMinutes)));
  };

  const handleSavePreset = () => {
    const parsedVol = Number(newPresetVolume.replace(/[^0-9]/g, ''));
    const volumeToSave = Number.isFinite(parsedVol) && parsedVol >= 50 ? parsedVol : selectedVolume;
    const labelToSave = newPresetLabel.trim() || `${volumeToSave} ml`;
    const updated = addCustomPreset(labelToSave, volumeToSave);
    setCustomPresets(updated);
    setSelectedVolume(Math.max(50, Math.min(1500, Math.round(volumeToSave))));
    setAddingPreset(false);
    setNewPresetLabel('');
    setNewPresetVolume('');
  };

  const handleSubmit = () => {
    const now = new Date();
    let loggedAtDate = now;
    let isToday = true;

    if (fixedDate) {
      const [y, m, d] = fixedDate.split('-').map(Number);
      if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
        loggedAtDate = new Date(y!, m! - 1, d!, 12, 0, 0, 0);
        isToday = false;
      }
    } else if (selectedWhen === 'earlier') {
      const maxNow = getMinutesSinceMidnight(now);
      const safeMinutes = Math.max(0, Math.min(maxNow, clampedEarlierMinutes));
      loggedAtDate = buildDateWithMinutes(now, safeMinutes);
    } else if (selectedWhen === 'yesterday') {
      loggedAtDate = buildYesterdayDate(now);
      isToday = false;
    }

    onSubmit({
      volume_ml: selectedVolume,
      container: 'custom',
      drink: selectedDrink,
      logged_at: loggedAtDate.toISOString(),
      isToday,
    });
  };

  const earlierTimeLabel = formatTimeHHmm(earlierPreviewDate.toISOString(), i18n.language);
  const yesterdayTimeLabel = formatTimeHHmm(yesterdayPreviewDate.toISOString(), i18n.language);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop} accessibilityViewIsModal>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityLabel={t('logSheet.dialogLabel')}
          style={styles.sheet}
          testID="log-sheet-modal"
        >
          <View style={styles.handleBar} />

          <View style={styles.headerRow}>
            <Text accessibilityRole="header" style={styles.title}>
              {t('logSheet.title')}
            </Text>
            <IconButton
              accessibilityLabel={t('common.close')}
              icon={<CloseIcon />}
              disabled={isSubmitting}
              onPress={onClose}
              testID="log-sheet-close"
            />
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sectionLabel}>{t('logSheet.quantityLabel')}</Text>
            <View style={styles.volumeGrid}>
              {VOLUME_OPTIONS.map((volume) => {
                const isSelected = selectedVolume === volume;
                return (
                  <Pressable
                    key={volume}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatVolumeNumber(volume, i18n.language)} ml`}
                    accessibilityState={{ selected: isSelected }}
                    disabled={isSubmitting}
                    onPress={() => setSelectedVolume(volume)}
                    testID={`log-sheet-volume-${volume}`}
                    style={({ pressed }) => [
                      styles.volumeCell,
                      isSelected ? styles.volumeCellSelected : styles.volumeCellDefault,
                      pressed && !isSelected && { backgroundColor: theme.colors.secondaryHover },
                    ]}
                  >
                    {isSelected ? (
                      <StateCheckIcon color={theme.colors.primarySoftForeground} />
                    ) : null}
                    <Text
                      style={[
                        styles.volumeText,
                        {
                          color: isSelected
                            ? theme.colors.primarySoftForeground
                            : theme.colors.foreground,
                        },
                      ]}
                    >
                      {formatVolumeNumber(volume, i18n.language)} ml
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.favoritesHeaderRow}>
              <Text style={styles.sectionLabel}>{t('logSheet.favoritesLabel')}</Text>
              {customPresets.length < 3 && !addingPreset ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setNewPresetVolume(String(selectedVolume));
                    setAddingPreset(true);
                  }}
                  testID="log-sheet-add-favorite-button"
                >
                  <Text style={styles.addFavoriteLink}>{t('logSheet.addFavorite')}</Text>
                </Pressable>
              ) : null}
            </View>

            {customPresets.length > 0 ? (
              <View style={styles.chipsRow} testID="log-sheet-favorites-row">
                {customPresets.map((preset) => (
                  <View key={preset.id} style={styles.favoriteChipWrap}>
                    <Chip
                      label={`${preset.label} · ${formatVolumeNumber(preset.volume_ml, i18n.language)} ml`}
                      selected={selectedVolume === preset.volume_ml}
                      disabled={isSubmitting}
                      onPress={() => setSelectedVolume(preset.volume_ml)}
                      testID={`log-sheet-favorite-${preset.id}`}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('logSheet.removeFavorite', { label: preset.label })}
                      onPress={() => setCustomPresets(removeCustomPreset(preset.id))}
                      style={styles.removeFavoriteBtn}
                      testID={`log-sheet-remove-favorite-${preset.id}`}
                    >
                      <Text style={styles.removeFavoriteText}>×</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            {addingPreset ? (
              <View style={styles.addFavoriteBox} testID="log-sheet-add-favorite-form">
                <TextInput
                  value={newPresetLabel}
                  onChangeText={setNewPresetLabel}
                  placeholder={t('logSheet.favoriteNamePlaceholder')}
                  placeholderTextColor={theme.colors.mutedForeground}
                  maxLength={20}
                  style={styles.favoriteInput}
                  testID="log-sheet-favorite-name-input"
                />
                <TextInput
                  value={newPresetVolume}
                  onChangeText={setNewPresetVolume}
                  placeholder="ml"
                  placeholderTextColor={theme.colors.mutedForeground}
                  keyboardType="number-pad"
                  maxLength={4}
                  style={styles.favoriteVolumeInput}
                  testID="log-sheet-favorite-volume-input"
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={handleSavePreset}
                  style={styles.saveFavoriteBtn}
                  testID="log-sheet-save-favorite-button"
                >
                  <Text style={styles.saveFavoriteBtnText}>{t('common.save')}</Text>
                </Pressable>
              </View>
            ) : null}

            {fixedDate ? (
              <View style={styles.fixedDateBanner} testID="log-sheet-fixed-date">
                <Text style={styles.fixedDateText}>
                  {t('logSheet.fixedDateLabel', {
                    date: fixedDate.split('-').reverse().slice(0, 2).join('/'),
                  })}
                </Text>
              </View>
            ) : (
              <>
                <Text style={styles.sectionLabel}>{t('logSheet.whenLabel')}</Text>
                <View style={styles.chipsRow}>
                  <Chip
                    label={t('logSheet.whenNow')}
                    selected={selectedWhen === 'now'}
                    disabled={isSubmitting}
                    onPress={() => handleSelectWhen('now')}
                    testID="log-sheet-when-now"
                  />
                  <Chip
                    label={t('logSheet.whenEarlier')}
                    selected={selectedWhen === 'earlier'}
                    disabled={isSubmitting}
                    onPress={() => handleSelectWhen('earlier')}
                    testID="log-sheet-when-earlier"
                  />
                  <Chip
                    label={t('logSheet.whenYesterday')}
                    selected={selectedWhen === 'yesterday'}
                    disabled={isSubmitting}
                    onPress={() => handleSelectWhen('yesterday')}
                    testID="log-sheet-when-yesterday"
                  />
                </View>

                {selectedWhen === 'earlier' ? (
                  <View style={styles.earlierBox} testID="log-sheet-earlier-picker">
                    <IconButton
                      accessibilityLabel={t('logSheet.timeEarlierDecrease')}
                      icon={<MinusIcon />}
                      disabled={isSubmitting || clampedEarlierMinutes <= 0}
                      onPress={() => handleAdjustEarlier(-EARLIER_STEP_MINUTES)}
                      testID="log-sheet-earlier-minus"
                    />
                    <Text accessibilityLiveRegion="polite" style={styles.earlierTimeText}>
                      {t('logSheet.timeEarlierLabel', { time: earlierTimeLabel })}
                    </Text>
                    <IconButton
                      accessibilityLabel={t('logSheet.timeEarlierIncrease')}
                      icon={<PlusIcon />}
                      disabled={isSubmitting || clampedEarlierMinutes >= maxEarlierMinutes}
                      onPress={() => handleAdjustEarlier(EARLIER_STEP_MINUTES)}
                      testID="log-sheet-earlier-plus"
                    />
                  </View>
                ) : null}

                {selectedWhen === 'yesterday' ? (
                  <Text style={styles.yesterdayHint} testID="log-sheet-yesterday-hint">
                    {t('logSheet.yesterdayHint', { time: yesterdayTimeLabel })}
                  </Text>
                ) : null}
              </>
            )}

            <Text style={styles.sectionLabel}>{t('logSheet.drinkLabel')}</Text>
            <View style={styles.chipsRow}>
              {DRINK_OPTIONS.map((drink) => {
                const isSelected = selectedDrink === drink;
                return (
                  <Chip
                    key={drink}
                    label={t(`logSheet.drinks.${drink}`)}
                    selected={isSelected}
                    disabled={isSubmitting}
                    icon={renderDrinkIcon(drink, isSelected)}
                    onPress={() => setSelectedDrink(drink)}
                    testID={`log-sheet-drink-${drink}`}
                  />
                );
              })}
            </View>
          </ScrollView>

          <Button
            label={t('logSheet.submit', {
              volume: formatVolumeNumber(selectedVolume, i18n.language),
            })}
            variant="primary"
            fullWidth
            loading={isSubmitting}
            onPress={handleSubmit}
            testID="log-sheet-submit"
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: theme.colors.modalBackdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: theme.sizes.webAppMaxWidth,
    alignSelf: 'center',
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radii.sheet,
    borderTopRightRadius: theme.radii.sheet,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.smd,
    paddingBottom: theme.spacing.safeBottom,
    maxHeight: '85%',
    gap: theme.spacing.md,
  },
  handleBar: {
    width: theme.sizes.sheetHandleWidth,
    height: theme.sizes.sheetHandleHeight,
    borderRadius: theme.radii.sheetHandle,
    backgroundColor: theme.colors.sheetHandle,
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  title: {
    ...theme.typography.sectionTitle,
    color: theme.colors.foreground,
    flexShrink: 1,
  },
  scrollArea: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: theme.spacing.sm,
    paddingBottom: theme.spacing.sm,
  },
  sectionLabel: {
    ...theme.typography.labelStrong,
    color: theme.colors.foreground,
    marginTop: theme.spacing.xs,
  },
  volumeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  volumeCell: {
    flexBasis: '31%',
    flexGrow: 1,
    minHeight: theme.sizes.inputMinHeight,
    borderRadius: theme.radii.input,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xxs,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.sm,
  },
  volumeCellDefault: {
    backgroundColor: theme.colors.surface,
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.border,
  },
  volumeCellSelected: {
    backgroundColor: theme.colors.primarySoft,
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.primary,
  },
  volumeText: {
    ...theme.typography.button,
    flexShrink: 1,
    textAlign: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  earlierBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    padding: theme.spacing.sm,
    borderRadius: theme.radii.input,
    backgroundColor: theme.colors.background,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.borderSubtle,
  },
  earlierTimeText: {
    ...theme.typography.labelStrong,
    color: theme.colors.foreground,
    flex: 1,
    textAlign: 'center',
  },
  yesterdayHint: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  favoritesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  addFavoriteLink: {
    ...theme.typography.labelStrong,
    color: theme.colors.link,
  },
  favoriteChipWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xxxs,
  },
  removeFavoriteBtn: {
    width: theme.sizes.checkboxSize,
    height: theme.sizes.checkboxSize,
    borderRadius: theme.radii.chip,
    backgroundColor: theme.colors.chipNeutralBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeFavoriteText: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  addFavoriteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  favoriteInput: {
    flex: 1,
    minHeight: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.input,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.inputBorder,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.md,
    ...theme.typography.bodySmall,
    color: theme.colors.foreground,
  },
  favoriteVolumeInput: {
    width: theme.sizes.tabItemMinWidth,
    minHeight: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.input,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.inputBorder,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.sm,
    textAlign: 'center',
    ...theme.typography.bodySmall,
    color: theme.colors.foreground,
  },
  saveFavoriteBtn: {
    minHeight: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.input,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveFavoriteBtnText: {
    ...theme.typography.labelStrong,
    color: theme.colors.primaryForeground,
  },
  fixedDateBanner: {
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radii.input,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  fixedDateText: {
    ...theme.typography.bodySmall,
    color: theme.colors.primarySoftForeground,
  },
});
