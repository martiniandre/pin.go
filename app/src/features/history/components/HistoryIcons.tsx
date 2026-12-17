import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

interface IconProps {
  color?: string;
  size?: number;
}

export function LockIcon({
  color = theme.colors.mutedForeground,
  size = theme.sizes.iconSm,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="5"
        y="11"
        width="14"
        height="10"
        rx="2"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8 11V7a4 4 0 0 1 8 0v4"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CheckTabIcon({
  color = theme.colors.foreground,
  size = theme.sizes.iconSm,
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

export function TrashIcon({
  color = theme.colors.mutedForeground,
  size = theme.sizes.iconBody,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 7h16M9 7V4h6v3M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function HistoryCupIcon({
  color = theme.colors.primarySoftForeground,
  size = theme.sizes.iconBody,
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

export function HistoryBottleIcon({
  color = theme.colors.primarySoftForeground,
  size = theme.sizes.iconBody,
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

export function CalendarIcon({
  color = theme.colors.primarySoftForeground,
  size = theme.sizes.iconMd,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="3"
        y="5"
        width="18"
        height="16"
        rx="3"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8 3v4M16 3v4M3 10h18"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChevronRightIcon({
  color = theme.colors.mutedForeground,
  size = theme.sizes.iconMd,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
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

export function HistoryDropIcon({
  color = theme.colors.primarySoftForeground,
  size = theme.sizes.iconBody,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3C9.5 7 6 11 6 14.5a6 6 0 0 0 12 0C18 11 14.5 7 12 3z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinejoin="round"
      />
    </Svg>
  );
}
