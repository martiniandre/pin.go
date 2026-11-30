import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { BottomTabBar, type TabKey } from '@/shared/ui';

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

    if (activeTab !== tab && !event.defaultPrevented) {
      navigateToTab(targetRoute.key);
    }
  };

  return <BottomTabBar activeTab={activeTab} onSelectTab={handleSelectTab} />;
}

/**
 * Three-tab navigator shell for Início, Histórico, and Perfil guarded by authenticated session + consents.
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const { status } = useAuth();

  if (status === 'unauthenticated') {
    return <Redirect href="/(auth)/sign-in" />;
  }

  if (status === 'needs_consent') {
    return <Redirect href="/(auth)/terms" />;
  }

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={t('common.loading')}
          accessibilityState={{ busy: true }}
          style={styles.loadingContent}
          testID="tabs-loading"
        >
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.loadingText}>{t('common.loading')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={renderTabBar}>
      <Tabs.Screen name="home" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="history" options={{ title: t('tabs.history') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  loadingContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.screenHorizontal,
    gap: theme.spacing.md,
  },
  loadingText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.mutedForeground,
  },
});
