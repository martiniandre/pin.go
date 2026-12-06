import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { theme } from '@/shared/theme/tokens';

export type NoticeBannerVariant = 'info' | 'warning' | 'error' | 'success';

export interface NoticeBannerProps {
  message: string;
  title?: string;
  variant?: NoticeBannerVariant;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
  dismissLabel?: string;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface BannerPalette {
  backgroundColor: string;
  borderColor: string;
  titleColor: string;
  messageColor: string;
  actionTextColor: string;
}

const BANNER_PALETTES: Record<NoticeBannerVariant, BannerPalette> = {
  info: {
    backgroundColor: theme.colors.primarySoft,
    borderColor: theme.colors.primarySoft,
    titleColor: theme.colors.primarySoftForeground,
    messageColor: theme.colors.foreground,
    actionTextColor: theme.colors.primary,
  },
  warning: {
    backgroundColor: theme.colors.warningSoft,
    borderColor: theme.colors.warningSoft,
    titleColor: theme.colors.warningForeground,
    messageColor: theme.colors.warningForeground,
    actionTextColor: theme.colors.warningForeground,
  },
  error: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.destructive,
    titleColor: theme.colors.destructive,
    messageColor: theme.colors.foreground,
    actionTextColor: theme.colors.destructive,
  },
  success: {
    backgroundColor: theme.colors.successSoft,
    borderColor: theme.colors.successSoft,
    titleColor: theme.colors.successForeground,
    messageColor: theme.colors.successForeground,
    actionTextColor: theme.colors.successForeground,
  },
};

/**
 * Accessible inline notice banner for info blocks, offline notices, and recoverable errors.
 */
export function NoticeBanner({
  message,
  title,
  variant = 'info',
  icon,
  actionLabel,
  onAction,
  actionDisabled = false,
  dismissLabel,
  onDismiss,
  style,
  testID,
}: NoticeBannerProps) {
  const palette = BANNER_PALETTES[variant];
  const isAlert = variant === 'error' || variant === 'warning';

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        {
          backgroundColor: palette.backgroundColor,
          borderColor: palette.borderColor,
        },
        style,
      ]}
    >
      {title || icon ? (
        <View style={styles.headerRow}>
          {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
          {title ? (
            <Text style={[styles.title, { color: palette.titleColor }]}>{title}</Text>
          ) : null}
        </View>
      ) : null}

      <Text
        accessibilityRole={isAlert ? 'alert' : undefined}
        accessibilityLiveRegion={isAlert ? 'polite' : 'none'}
        style={[styles.message, { color: palette.messageColor }]}
      >
        {message}
      </Text>

      {(actionLabel && onAction) || (dismissLabel && onDismiss) ? (
        <View style={styles.actionsRow}>
          {actionLabel && onAction ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
              accessibilityState={{ disabled: Boolean(actionDisabled) }}
              disabled={actionDisabled}
              onPress={onAction}
              testID={testID ? `${testID}-action` : undefined}
              style={({ pressed }) => [
                styles.actionButton,
                pressed && !actionDisabled && { backgroundColor: theme.colors.secondaryHover },
              ]}
            >
              <Text
                style={[
                  styles.actionLabel,
                  {
                    color: actionDisabled
                      ? theme.colors.disabledForeground
                      : palette.actionTextColor,
                  },
                ]}
              >
                {actionLabel}
              </Text>
            </Pressable>
          ) : null}
          {dismissLabel && onDismiss ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={dismissLabel}
              onPress={onDismiss}
              testID={testID ? `${testID}-dismiss` : undefined}
              style={({ pressed }) => [
                styles.actionButton,
                pressed && { backgroundColor: theme.colors.secondaryHover },
              ]}
            >
              <Text style={[styles.actionLabel, { color: palette.messageColor }]}>
                {dismissLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: theme.radii.button,
    borderWidth: theme.sizes.borderWidthThin,
    paddingVertical: theme.spacing.mlg,
    paddingHorizontal: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  title: {
    ...theme.typography.labelStrong,
    flexShrink: 1,
  },
  message: {
    ...theme.typography.bodySmall,
    flexShrink: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xxxs,
  },
  actionButton: {
    minHeight: theme.sizes.minTouchTarget,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radii.input,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.border,
  },
  actionLabel: {
    ...theme.typography.labelStrong,
  },
});
