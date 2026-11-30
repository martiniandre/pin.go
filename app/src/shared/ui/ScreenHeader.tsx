import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

import { IconButton } from './IconButton';

export interface ScreenHeaderProps {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  backDisabled?: boolean;
  rightSlot?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function BackChevronIcon() {
  return (
    <Svg width={theme.sizes.iconTab} height={theme.sizes.iconTab} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15 5l-7 7 7 7"
        stroke={theme.colors.foreground}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Top sub-screen header with a 44x44 accessible back button and screen heading.
 */
export function ScreenHeader({
  title,
  onBack,
  backLabel,
  backDisabled = false,
  rightSlot,
  style,
  testID,
}: ScreenHeaderProps) {
  return (
    <View testID={testID} style={[styles.container, style]}>
      {onBack && backLabel ? (
        <IconButton
          accessibilityLabel={backLabel}
          disabled={backDisabled}
          icon={<BackChevronIcon />}
          onPress={onBack}
          testID={testID ? `${testID}-back` : undefined}
        />
      ) : null}
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
  },
  title: {
    ...theme.typography.subHeaderTitle,
    color: theme.colors.foreground,
    flex: 1,
    flexShrink: 1,
  },
  rightSlot: {
    flexShrink: 0,
  },
});
