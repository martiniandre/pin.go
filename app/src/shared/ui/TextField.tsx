import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { theme } from '@/shared/theme/tokens';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  helperText?: string;
  error?: string;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

/**
 * Accessible text input with visible label, 3:1 input border contrast, and polite error announcement.
 */
export function TextField({
  label,
  helperText,
  error,
  accessibilityLabel,
  editable = true,
  secureTextEntry,
  onFocus,
  onBlur,
  containerStyle,
  inputStyle,
  testID,
  ...rest
}: TextFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  const hasError = Boolean(error);
  const borderColor = hasError
    ? theme.colors.destructive
    : isFocused
      ? theme.colors.primary
      : theme.colors.inputBorder;
  const borderWidth =
    hasError || isFocused ? theme.sizes.borderWidthSelected : theme.sizes.borderWidthThin;

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...rest}
        accessibilityLabel={accessibilityLabel ?? label}
        editable={editable}
        secureTextEntry={secureTextEntry}
        placeholderTextColor={theme.colors.mutedForeground}
        testID={testID}
        onFocus={(event) => {
          setIsFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setIsFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          {
            borderColor,
            borderWidth,
            backgroundColor: editable ? theme.colors.surface : theme.colors.disabled,
            color: editable ? theme.colors.foreground : theme.colors.disabledForeground,
          },
          inputStyle,
        ]}
      />
      {hasError ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorText}>
          {error}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.xs,
  },
  label: {
    ...theme.typography.labelStrong,
    color: theme.colors.foreground,
  },
  input: {
    minHeight: theme.sizes.inputMinHeight,
    borderRadius: theme.radii.input,
    paddingHorizontal: theme.spacing.mlg,
    paddingVertical: theme.spacing.md,
    fontFamily: theme.typography.bodyBold.fontFamily,
    fontSize: theme.typography.body.fontSize,
    fontWeight: theme.typography.bodyBold.fontWeight,
  },
  helperText: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  errorText: {
    ...theme.typography.caption,
    color: theme.colors.destructive,
  },
});
