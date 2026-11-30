import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { theme } from '@/shared/theme/tokens';

export type CardRadius = 'default' | 'sm' | 'md';
export type CardPadding = 'none' | keyof typeof theme.spacing;

export interface CardProps extends ViewProps {
  children: React.ReactNode;
  radius?: CardRadius;
  padding?: CardPadding;
  style?: StyleProp<ViewStyle>;
}

const RADIUS_MAP: Record<CardRadius, number> = {
  default: theme.radii.card,
  sm: theme.radii.cardSm,
  md: theme.radii.cardMd,
};

/**
 * Surface container using subtle border and design-system radius/spacing tokens.
 */
export function Card({ children, radius = 'default', padding = 'lg', style, ...rest }: CardProps) {
  const resolvedPadding = padding === 'none' ? theme.spacing.none : theme.spacing[padding];

  return (
    <View
      {...rest}
      style={[
        styles.base,
        {
          borderRadius: RADIUS_MAP[radius],
          padding: resolvedPadding,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.borderSubtle,
    borderWidth: theme.sizes.borderWidthThin,
    overflow: 'hidden',
  },
});
