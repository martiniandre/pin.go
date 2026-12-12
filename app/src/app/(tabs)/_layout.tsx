import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { useLocalRemindersSync } from '@/features/reminders/hooks/useReminders';
import { useContainersQuery, usePetQuery } from '@/features/water-log/hooks/useWaterLog';
import { useWidgetSync } from '@/features/widget/hooks/useWidgetSync';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { BottomTabBar, RouteLoadingView, type TabKey } from '@/shared/ui';

type ExpoTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_KEYS: readonly TabKey[] = ['home', 'history', 'profile'];

function isTabKey(routeName: string): routeName is TabKey {
  return (TAB_KEYS as readonly string[]).includes(routeName);
}

function renderTabBar({ state, emitter, navigateToTab }: ExpoTabBarProps) {
  const activeRoute = state.routes[state.index];
  const activeTab: TabKey = activeRoute && isTabKey(activeRoute.name) ? activeRoute.name : 'home';

  const handleSelectTab = (tab: TabKey) => {
    const targetRoute = state.routes.find((route) => route.name === tab);
    if (!targetRoute) {
      return;
    }

    const event = emitter.emit({
      type: 'tabPress',
      target: targetRoute.key,
      canPreventDefault: true,
    });

    if (!event.defaultPrevented) {
      navigateToTab(targetRoute.key);
    }
  };

  return <BottomTabBar activeTab={activeTab} onSelectTab={handleSelectTab} />;
}

/**
 * Tab navigator protected by session, consent, and pet setup checks (RNF-07, RF-03, RF-10).
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const { status } = useAuth();
  const petQuery = usePetQuery({ enabled: status === 'authenticated' });
  // Prefetch container presets in parallel with /v1/pet to avoid a cold-start waterfall.
  useContainersQuery({ enabled: status === 'authenticated' });
  useWidgetSync();
  useLocalRemindersSync();

  if (status === 'unauthenticated') {
    return <Redirect href="/(auth)/sign-in" />;
  }

  if (status === 'loading' || (status === 'authenticated' && petQuery.isLoading && !petQuery.data)) {
    return <RouteLoadingView testID="tabs-loading" label={t('common.loading')} />;
  }

  if (petQuery.data?.needs_setup) {
    return <Redirect href="/(auth)/pet-name" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'shift',
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
      tabBar={renderTabBar}
    >
      <Tabs.Screen name="home" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="history" options={{ title: t('tabs.history') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
