import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import {
  useContainersQuery,
  usePetQuery,
  useSyncPendingLogs,
} from '@/features/water-log/hooks/useWaterLog';
import { enqueuePendingLog } from '@/features/water-log/lib/offlineQueue';

import type { QuickActionsPort, WidgetBridgePort } from '../ports';
import { defaultWidgetBridge } from '../providers/nativeWidgetBridge';
import { buildDefaultQuickActions, defaultQuickActionsAdapter } from '../providers/quickActions';
import type { WidgetSnapshot } from '../types';

export function useWidgetSync(options?: {
  widgetBridge?: WidgetBridgePort;
  quickActions?: QuickActionsPort;
}) {
  const { t, i18n } = useTranslation();
  const widgetBridge = options?.widgetBridge ?? defaultWidgetBridge;
  const quickActions = options?.quickActions ?? defaultQuickActionsAdapter;
  const petQuery = usePetQuery();
  const containersQuery = useContainersQuery();
  const { syncNow } = useSyncPendingLogs();

  const drainAndSyncWidgetTaps = useCallback(async () => {
    const pendingTaps = await widgetBridge.drainPendingTaps();
    if (pendingTaps.length === 0) {
      return 0;
    }
    for (const tap of pendingTaps) {
      enqueuePendingLog({
        id: tap.id,
        logged_at: tap.loggedAt,
        volume_ml: tap.volumeMl,
        container: tap.container,
        drink: 'water',
        source: tap.source,
      });
    }
    await syncNow();
    return pendingTaps.length;
  }, [syncNow, widgetBridge]);

  useEffect(() => {
    void drainAndSyncWidgetTaps();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void drainAndSyncWidgetTaps();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [drainAndSyncWidgetTaps]);

  useEffect(() => {
    if (!petQuery.data) {
      return;
    }
    const cupMl =
      containersQuery.data?.items.find((item) => item.kind === 'cup')?.volume_ml ?? 250;
    const bottleMl =
      containersQuery.data?.items.find((item) => item.kind === 'bottle')?.volume_ml ?? 500;

    const activeLanguage: 'pt-BR' | 'en' = i18n.language.toLowerCase().startsWith('en')
      ? 'en'
      : 'pt-BR';
    const snapshot: WidgetSnapshot = {
      petName: petQuery.data.name,
      petColor: petQuery.data.color,
      petState: petQuery.data.state,
      lives: petQuery.data.lives,
      maxLives: petQuery.data.max_lives,
      todayMl: petQuery.data.today.total_ml,
      goalMl: petQuery.data.today.goal_ml,
      defaultCupMl: cupMl,
      defaultBottleMl: bottleMl,
      language: activeLanguage,
      snapshotDate: petQuery.data.today.date,
      updatedAt: new Date().toISOString(),
    };

    void widgetBridge.syncSnapshot(snapshot);
    void quickActions.setShortcuts(
      buildDefaultQuickActions({
        cupLabel: t('widget.shortcutCup'),
        bottleLabel: t('widget.shortcutBottle'),
        cupMl,
        bottleMl,
      }),
    );
  }, [containersQuery.data, i18n.language, petQuery.data, quickActions, t, widgetBridge]);

  return { drainAndSyncWidgetTaps };
}
