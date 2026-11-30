import React from 'react';
import {
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { theme } from '@/shared/theme/tokens';

export type IconButtonVariant = 'default' | 'ghost';

export interface IconButtonProps {
  icon: React.ReactNode;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  variant?: IconButtonVariant;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Circular 44x44 icon-only button that enforces a mandatory accessibilityLabel.
 */
export function IconButton({
  icon,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  disabled = false,
  variant = 'default',
  style,
  testID,
}: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        variant === 'default'
          ? {
              backgroundColor: disabled
                ? theme.colors.disabled
                : pressed
                  ? theme.colors.secondaryHover
                  : theme.colors.surface,
              borderWidth: theme.sizes.borderWidthThin,
              borderColor: disabled ? theme.colors.transparent : theme.colors.border,
            }
          : {
              backgroundColor:
                pressed && !disabled ? theme.colors.primarySoft : theme.colors.transparent,
            },
        style,
      ]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: theme.sizes.minTouchTarget,
    height: theme.sizes.minTouchTarget,
    borderRadius: theme.radii.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
