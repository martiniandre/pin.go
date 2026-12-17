import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useContainersQuery,
  useCreateWaterLogMutation,
} from '@/features/water-log/hooks/useWaterLog';
import { triggerLightHaptic } from '@/shared/lib/haptics';
import { useAuth } from '@/shared/providers/AuthProvider';
import { RouteLoadingView } from '@/shared/ui';

/**
 * Deep-link target for Home Icon Quick Actions (RF-26) and Widget taps (RF-25):
 * pingo://quick-log?container=cup|bottle&source=shortcut|widget
 */
export default function QuickLogRoute() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ container?: string; source?: string }>();
  const { status } = useAuth();
  const containersQuery = useContainersQuery();
  const createLog = useCreateWaterLogMutation();
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (status !== 'authenticated' || triggeredRef.current) {
      return;
    }
    triggeredRef.current = true;
    const container = params.container === 'bottle' ? 'bottle' : 'cup';
    const source = params.source === 'widget' ? 'widget' : 'shortcut';
    const cupMl =
      containersQuery.data?.items.find((item) => item.kind === 'cup')?.volume_ml ?? 250;
    const bottleMl =
      containersQuery.data?.items.find((item) => item.kind === 'bottle')?.volume_ml ?? 500;
    const volumeMl = container === 'bottle' ? bottleMl : cupMl;

    triggerLightHaptic();
    void createLog
      .logWater({
        volume_ml: volumeMl,
        container,
        drink: 'water',
        source,
      })
      .finally(() => {
        router.replace('/(tabs)/home');
      });
  }, [containersQuery.data, createLog, params.container, params.source, router, status]);

  if (status === 'unauthenticated') {
    return <Redirect href="/(auth)/sign-in" />;
  }

  return <RouteLoadingView testID="quick-log-loading" label={t('common.loading')} />;
}
