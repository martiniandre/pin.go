import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { theme } from '@/shared/theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'apple' | 'ghost';

export interface ButtonProps {
  label?: string;
  children?: React.ReactNode;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}

interface VariantStyle {
  backgroundColor: string;
  pressedBackgroundColor: string;
  borderColor: string;
  borderWidth: number;
  textColor: string;
}

const VARIANT_STYLES: Record<ButtonVariant, VariantStyle> = {
  primary: {
    backgroundColor: theme.colors.primary,
    pressedBackgroundColor: theme.colors.primaryHover,
    borderColor: theme.colors.transparent,
    borderWidth: theme.sizes.borderWidthThin,
    textColor: theme.colors.primaryForeground,
  },
  secondary: {
    backgroundColor: theme.colors.surface,
    pressedBackgroundColor: theme.colors.secondaryHover,
    borderColor: theme.colors.border,
    borderWidth: theme.sizes.borderWidthThin,
    textColor: theme.colors.foreground,
  },
  destructive: {
    backgroundColor: theme.colors.destructive,
    pressedBackgroundColor: theme.colors.destructiveHover,
    borderColor: theme.colors.transparent,
    borderWidth: theme.sizes.borderWidthThin,
    textColor: theme.colors.destructiveForeground,
  },
  apple: {
    backgroundColor: theme.colors.apple,
    pressedBackgroundColor: theme.colors.appleHover,
    borderColor: theme.colors.transparent,
    borderWidth: theme.sizes.borderWidthThin,
    textColor: theme.colors.appleForeground,
  },
  ghost: {
    backgroundColor: theme.colors.transparent,
    pressedBackgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.transparent,
    borderWidth: theme.sizes.borderWidthThin,
    textColor: theme.colors.link,
  },
};

/**
 * Accessible button supporting all design-system variants, loading indicator, and dynamic font scaling.
 */
export function Button({
  label,
  children,
  variant = 'primary',
  disabled = false,
  loading = false,
  leftIcon,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  fullWidth = false,
  style,
  textStyle,
  testID,
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);
  const variantToken = VARIANT_STYLES[variant];
  const resolvedTextColor = isDisabled ? theme.colors.disabledForeground : variantToken.textColor;
  const resolvedLabel =
    accessibilityLabel ??
    (typeof label === 'string' ? label : typeof children === 'string' ? children : undefined);

  const renderContent = () => {
    if (children !== undefined && typeof children !== 'string') {
      return children;
    }

    const contentText = typeof children === 'string' ? children : label;
    if (!contentText) {
      return null;
    }

    return (
      <Text style={[styles.label, { color: resolvedTextColor }, textStyle]}>{contentText}</Text>
    );
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={resolvedLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
      disabled={isDisabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        fullWidth && styles.fullWidth,
        {
          backgroundColor: isDisabled
            ? variant === 'ghost'
              ? theme.colors.transparent
              : theme.colors.disabled
            : pressed
              ? variantToken.pressedBackgroundColor
              : variantToken.backgroundColor,
          borderColor: isDisabled ? theme.colors.transparent : variantToken.borderColor,
          borderWidth: variantToken.borderWidth,
        },
        style,
      ]}
    >
      {loading ? (
        <View style={styles.iconSlot}>
          <ActivityIndicator
            size="small"
            color={resolvedTextColor}
            testID={testID ? `${testID}-loading` : undefined}
          />
        </View>
      ) : leftIcon ? (
        <View style={styles.iconSlot}>{leftIcon}</View>
      ) : null}
      {renderContent()}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: theme.sizes.primaryButtonMinHeight,
    borderRadius: theme.radii.button,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullWidth: {
    width: '100%',
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: theme.spacing.smd,
  },
  label: {
    ...theme.typography.button,
    textAlign: 'center',
    includeFontPadding: false,
    flexShrink: 1,
  },
});
