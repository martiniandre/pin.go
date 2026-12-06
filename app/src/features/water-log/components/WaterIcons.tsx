import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

interface IconProps {
  color?: string;
  size?: number;
}

export function CupIcon({
  color = theme.colors.primaryForeground,
  size = theme.sizes.iconLog,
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

export function BottleIcon({
  color = theme.colors.foreground,
  size = theme.sizes.iconLog,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8 12h8"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PauseIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 5v14M15 5v14"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function ShareIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3v11m0-11 4 4m-4-4-4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CloseIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 6l12 12M18 6L6 18"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function InfoCircleIcon({
  color = theme.colors.warningForeground,
  size = theme.sizes.iconBody,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={theme.sizes.borderWidthSelected} />
      <Path
        d="M12 11v5M12 8h.01"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function MinusIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconTab} height={theme.sizes.iconTab} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12h14"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PlusIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconTab} height={theme.sizes.iconTab} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 5v14M5 12h14"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function StateCheckIcon({ color = theme.colors.successForeground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconSm} height={theme.sizes.iconSm} viewBox="0 0 24 24" fill="none">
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

export function WaterDrinkIcon({ color = theme.colors.primarySoftForeground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconSm} height={theme.sizes.iconSm} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3C9.5 7 6 11 6 14.5a6 6 0 0 0 12 0C18 11 14.5 7 12 3z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function TeaDrinkIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconSm} height={theme.sizes.iconSm} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 9h10v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinejoin="round"
      />
      <Path
        d="M15 10h2a2.5 2.5 0 0 1 0 5h-2"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function CoffeeDrinkIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconSm} height={theme.sizes.iconSm} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 10h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-5zM16 11h2a2 2 0 0 1 0 4h-2"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8 4v3M12 4v3"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function JuiceDrinkIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconSm} height={theme.sizes.iconSm} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 9h10l-1 11H8L7 9zM14 9l2-5h3"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
