import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityRole,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

export type ChipVariant = 'default' | 'primary' | 'success' | 'premium' | 'warning';

export interface ChipProps {
  label: string;
  variant?: ChipVariant;
  selected?: boolean;
  icon?: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface ChipColorToken {
  backgroundColor: string;
  textColor: string;
  borderColor: string;
  selectedBackgroundColor: string;
  selectedTextColor: string;
  selectedBorderColor: string;
}

const CHIP_VARIANT_TOKENS: Record<ChipVariant, ChipColorToken> = {
  default: {
    backgroundColor: theme.colors.surface,
    textColor: theme.colors.foreground,
    borderColor: theme.colors.border,
    selectedBackgroundColor: theme.colors.primarySoft,
    selectedTextColor: theme.colors.primarySoftForeground,
    selectedBorderColor: theme.colors.primary,
  },
  primary: {
    backgroundColor: theme.colors.primarySoft,
    textColor: theme.colors.primarySoftForeground,
    borderColor: theme.colors.primarySoft,
    selectedBackgroundColor: theme.colors.primarySoft,
    selectedTextColor: theme.colors.primarySoftForeground,
    selectedBorderColor: theme.colors.primary,
  },
  success: {
    backgroundColor: theme.colors.successSoft,
    textColor: theme.colors.successForeground,
    borderColor: theme.colors.successSoft,
    selectedBackgroundColor: theme.colors.successSoft,
    selectedTextColor: theme.colors.successForeground,
    selectedBorderColor: theme.colors.successForeground,
  },
  premium: {
    backgroundColor: theme.colors.premiumSoft,
    textColor: theme.colors.premiumForeground,
    borderColor: theme.colors.premiumSoft,
    selectedBackgroundColor: theme.colors.premiumSoft,
    selectedTextColor: theme.colors.premiumForeground,
    selectedBorderColor: theme.colors.premiumForeground,
  },
  warning: {
    backgroundColor: theme.colors.warningSoft,
    textColor: theme.colors.warningForeground,
    borderColor: theme.colors.warningSoft,
    selectedBackgroundColor: theme.colors.warningSoft,
    selectedTextColor: theme.colors.warningForeground,
    selectedBorderColor: theme.colors.warningForeground,
  },
};

/**
 * Pill chip for status badges and selectable filters. Never communicates selection by color alone.
 */
export function Chip({
  label,
  variant = 'default',
  selected = false,
  icon,
  onPress,
  disabled = false,
  accessibilityLabel,
  accessibilityRole = 'button',
  style,
  testID,
}: ChipProps) {
  const tokens = CHIP_VARIANT_TOKENS[variant];
  const isInteractive = typeof onPress === 'function';
  const backgroundColor = disabled
    ? theme.colors.disabled
    : selected
      ? tokens.selectedBackgroundColor
      : tokens.backgroundColor;
  const textColor = disabled
    ? theme.colors.disabledForeground
    : selected
      ? tokens.selectedTextColor
      : tokens.textColor;
  const borderColor = disabled
    ? theme.colors.transparent
    : selected
      ? tokens.selectedBorderColor
      : tokens.borderColor;
  const borderWidth = selected ? theme.sizes.borderWidthSelected : theme.sizes.borderWidthThin;

  const content = (
    <>
      {selected ? (
        <View style={styles.iconWrapper} testID={testID ? `${testID}-selected-icon` : undefined}>
          <Svg
            width={theme.sizes.iconSm}
            height={theme.sizes.iconSm}
            viewBox="0 0 24 24"
            fill="none"
          >
            <Path
              d="M5 12l5 5 9-10"
              stroke={textColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      ) : null}
      {icon ? <View style={styles.iconWrapper}>{icon}</View> : null}
      <Text
        style={[
          selected ? theme.typography.chipLabelSelected : theme.typography.chipLabel,
          styles.label,
          { color: textColor },
        ]}
      >
        {label}
      </Text>
    </>
  );

  const containerStyle: StyleProp<ViewStyle> = [
    styles.base,
    isInteractive ? styles.interactive : styles.static,
    {
      backgroundColor,
      borderColor,
      borderWidth,
    },
    style,
  ];

  if (isInteractive) {
    return (
      <Pressable
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected: Boolean(selected), disabled: Boolean(disabled) }}
        disabled={disabled}
        onPress={onPress}
        testID={testID}
        style={({ pressed }) => [
          containerStyle,
          pressed && !disabled && !selected && { backgroundColor: theme.colors.secondaryHover },
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected ? { selected: true } : undefined}
      testID={testID}
      style={containerStyle}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: theme.radii.chip,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    gap: theme.spacing.xxs,
  },
  static: {
    minHeight: theme.sizes.chipMinHeight,
    paddingVertical: theme.spacing.xxs,
    paddingHorizontal: theme.spacing.md,
  },
  interactive: {
    minHeight: theme.sizes.minTouchTarget,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  iconWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
  },
});
