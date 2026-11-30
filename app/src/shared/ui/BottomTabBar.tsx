import React, { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

export type TabKey = 'home' | 'history' | 'profile';

export interface BottomTabBarProps {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface TabConfig {
  key: TabKey;
  labelKey: 'tabs.home' | 'tabs.history' | 'tabs.profile';
}

const TAB_ITEMS: readonly TabConfig[] = [
  { key: 'home', labelKey: 'tabs.home' },
  { key: 'history', labelKey: 'tabs.history' },
  { key: 'profile', labelKey: 'tabs.profile' },
];

function TabIcon({ tabKey, color }: { tabKey: TabKey; color: string }) {
  return (
    <Svg width={theme.sizes.iconTab} height={theme.sizes.iconTab} viewBox="0 0 24 24" fill="none">
      {tabKey === 'home' ? (
        <Path
          d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {tabKey === 'history' ? (
        <Path
          d="M4 20V10M10 20V4M16 20v-7M22 20H2"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {tabKey === 'profile' ? (
        <>
          <Circle
            cx="12"
            cy="8"
            r="4"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M4 21c0-4 4-6 8-6s8 2 8 6"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}
    </Svg>
  );
}

/**
 * Three-tab bottom navigation bar matching the Profile/Home prototype with active pill indicator.
 */
export function BottomTabBar({ activeTab, onSelectTab, style, testID }: BottomTabBarProps) {
  const { t } = useTranslation();
  const insets = useContext(SafeAreaInsetsContext);
  const bottomPadding = Math.max(theme.spacing.sm, insets?.bottom ?? theme.spacing.sm);

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={t('tabs.navigationLabel')}
      testID={testID}
      style={[styles.container, { paddingBottom: bottomPadding }, style]}
    >
      {TAB_ITEMS.map((item) => {
        const isActive = item.key === activeTab;
        const label = t(item.labelKey);
        const tintColor = isActive ? theme.colors.primary : theme.colors.mutedForeground;

        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: isActive }}
            onPress={() => onSelectTab(item.key)}
            testID={testID ? `${testID}-${item.key}` : undefined}
            style={styles.tabButton}
          >
            <View
              testID={testID ? `${testID}-${item.key}-pill` : undefined}
              style={[styles.iconPill, isActive && { backgroundColor: theme.colors.primarySoft }]}
            >
              <TabIcon tabKey={item.key} color={tintColor} />
            </View>
            <Text
              style={[
                isActive ? theme.typography.tabLabelSelected : theme.typography.tabLabel,
                styles.tabLabel,
                { color: tintColor },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
    minHeight: theme.sizes.tabBarHeight,
    paddingTop: theme.spacing.sm,
    backgroundColor: theme.colors.surface,
    borderTopWidth: theme.sizes.borderWidthThin,
    borderTopColor: theme.colors.border,
  },
  tabButton: {
    minWidth: theme.sizes.tabItemMinWidth,
    minHeight: theme.sizes.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: theme.spacing.xxxs,
    paddingHorizontal: theme.spacing.xs,
  },
  iconPill: {
    width: theme.sizes.tabIconContainerWidth,
    height: theme.sizes.tabIconContainerHeight,
    borderRadius: theme.radii.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    textAlign: 'center',
  },
});
