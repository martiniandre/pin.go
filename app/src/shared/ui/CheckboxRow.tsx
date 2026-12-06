import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

export type CheckboxTone = 'primary' | 'destructive';

export interface CheckboxRowProps {
  checked: boolean;
  onValueChange: (checked: boolean) => void;
  label: string | React.ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  tone?: CheckboxTone;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Accessible checkbox row with a >=44pt touch target and vector check icon that scales safely with system font sizes.
 */
export function CheckboxRow({
  checked,
  onValueChange,
  label,
  accessibilityLabel,
  accessibilityHint,
  tone = 'primary',
  disabled = false,
  style,
  testID,
}: CheckboxRowProps) {
  const checkedColor = tone === 'destructive' ? theme.colors.destructive : theme.colors.primary;
  const resolvedLabel = accessibilityLabel ?? (typeof label === 'string' ? label : undefined);

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={resolvedLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => onValueChange(!checked)}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        pressed && !disabled && { backgroundColor: theme.colors.secondaryHover },
        style,
      ]}
    >
      <View
        style={[
          styles.box,
          {
            backgroundColor: disabled
              ? theme.colors.disabled
              : checked
                ? checkedColor
                : theme.colors.surface,
            borderColor: disabled
              ? theme.colors.disabled
              : checked
                ? checkedColor
                : theme.colors.inputBorder,
          },
        ]}
      >
        {checked ? (
          <Svg
            width={theme.sizes.iconSm}
            height={theme.sizes.iconSm}
            viewBox="0 0 24 24"
            fill="none"
            testID={testID ? `${testID}-checkmark` : undefined}
          >
            <Path
              d="M5 12l5 5 9-10"
              stroke={disabled ? theme.colors.disabledForeground : theme.colors.primaryForeground}
              strokeWidth={theme.sizes.iconCheckStroke}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        ) : null}
      </View>
      <View style={styles.labelContainer}>
        {typeof label === 'string' ? (
          <Text style={[styles.labelText, disabled && { color: theme.colors.disabledForeground }]}>
            {label}
          </Text>
        ) : (
          label
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: theme.sizes.primaryButtonMinHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.md,
  },
  box: {
    width: theme.sizes.checkboxSize,
    height: theme.sizes.checkboxSize,
    borderRadius: theme.radii.checkbox,
    borderWidth: theme.sizes.borderWidthSelected,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  labelContainer: {
    flex: 1,
    minWidth: 0,
    paddingRight: theme.spacing.xs,
  },
  labelText: {
    ...theme.typography.bodyMedium,
    color: theme.colors.foreground,
  },
});
