import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

export type ListRowTone = 'default' | 'destructive';

export interface ListRowProps {
  label: string;
  leftIcon?: React.ReactNode;
  value?: string;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  showDivider?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: ListRowTone;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function ChevronRightIcon({ color }: { color: string }) {
  return (
    <Svg width={theme.sizes.iconBody} height={theme.sizes.iconBody} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 6l6 6-6 6"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Accessible row item for grouped settings and profile cards with >=56pt min height and large-font wrapping.
 */
export function ListRow({
  label,
  leftIcon,
  value,
  trailing,
  showChevron,
  showDivider = false,
  onPress,
  disabled = false,
  loading = false,
  tone = 'default',
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ListRowProps) {
  const isDisabled = Boolean(disabled || loading);
  const isInteractive = typeof onPress === 'function';
  const shouldShowChevron = showChevron ?? isInteractive;
  const labelColor = isDisabled
    ? theme.colors.disabledForeground
    : tone === 'destructive'
      ? theme.colors.destructive
      : theme.colors.foreground;

  const computedA11yLabel =
    accessibilityLabel ?? (value ? `${label}, ${value}` : label);

  const rowContent = (
    <>
      {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
      <Text style={[styles.label, { color: labelColor }]}>{label}</Text>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {trailing ? <View style={styles.trailingSlot}>{trailing}</View> : null}
      {loading ? (
        <ActivityIndicator
          size="small"
          color={theme.colors.primary}
          testID={testID ? `${testID}-loading` : undefined}
        />
      ) : shouldShowChevron ? (
        <View style={styles.chevronSlot}>
          <ChevronRightIcon color={theme.colors.mutedForeground} />
        </View>
      ) : null}
    </>
  );

  const dividerStyle = showDivider ? styles.divider : undefined;

  if (!isInteractive) {
    return (
      <View
        accessibilityLabel={computedA11yLabel}
        testID={testID}
        style={[styles.row, dividerStyle, style]}
      >
        {rowContent}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={computedA11yLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
      disabled={isDisabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        dividerStyle,
        pressed && !isDisabled && { backgroundColor: theme.colors.secondaryHover },
        style,
      ]}
    >
      {rowContent}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: theme.sizes.primaryButtonMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  divider: {
    borderTopWidth: theme.sizes.borderWidthThin,
    borderTopColor: theme.colors.borderSubtle,
  },
  leftIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  label: {
    ...theme.typography.rowTitle,
    flex: 1,
    flexShrink: 1,
  },
  value: {
    ...theme.typography.label,
    color: theme.colors.mutedForeground,
    flexShrink: 1,
    textAlign: 'right',
  },
  trailingSlot: {
    flexShrink: 0,
  },
  chevronSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
