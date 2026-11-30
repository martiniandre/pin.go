import React from 'react';
import Svg, { Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

interface IconProps {
  color?: string;
  size?: number;
}

export function CupActionIcon({
  color = theme.colors.primaryForeground,
  size = theme.sizes.iconMd,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 4h12l-1.5 16a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M6.5 9h11"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PauseActionIcon({
  color = theme.colors.foreground,
  size = theme.sizes.iconMd,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 5v14M15 5v14"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CheckActionIcon({
  color = theme.colors.successForeground,
  size = theme.sizes.iconBody,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12l5 5 9-10"
        stroke={color}
        strokeWidth={theme.sizes.iconCheckStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
