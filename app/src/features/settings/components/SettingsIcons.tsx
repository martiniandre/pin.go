import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

interface IconProps {
  color?: string;
  size?: number;
}

export function SparkleIcon({
  color = theme.colors.premiumForeground,
  size = theme.sizes.iconSm,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function TargetIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={theme.sizes.borderWidthSelected} />
      <Circle cx="12" cy="12" r="5" stroke={color} strokeWidth={theme.sizes.borderWidthSelected} />
      <Circle cx="12" cy="12" r="1" stroke={color} strokeWidth={theme.sizes.borderWidthSelected} />
    </Svg>
  );
}

export function RulerIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 16L16 4l4 4L8 20z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M8 8l2 2M11 5l2 2M5 11l2 2"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function BellIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M10 21h4"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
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

export function GlobeIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={theme.sizes.borderWidthSelected} />
      <Path
        d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function WidgetIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 5.5A1.5 1.5 0 0 1 5.5 4h4A1.5 1.5 0 0 1 11 5.5v4A1.5 1.5 0 0 1 9.5 11h-4A1.5 1.5 0 0 1 4 9.5v-4ZM13 5.5A1.5 1.5 0 0 1 14.5 4h4A1.5 1.5 0 0 1 20 5.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 13 9.5v-4ZM4 14.5A1.5 1.5 0 0 1 5.5 13h4a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 9.5 20h-4A1.5 1.5 0 0 1 4 18.5v-4ZM13 14.5a1.5 1.5 0 0 1 1.5-1.5h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4Z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ShareCardIcon({ color = theme.colors.foreground }: IconProps) {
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

export function LinkIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.7 5.22M14 11a5 5 0 0 0-7.07 0L4.81 13.12a5 5 0 0 0 7.07 7.07l1.41-1.41"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function InfoCircleIcon({
  color = theme.colors.foreground,
  size = theme.sizes.iconMd,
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

export function DownloadIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3v12M7 10l5 5 5-5"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5 21h14"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function TrashIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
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

export function LogoutIcon({ color = theme.colors.foreground }: IconProps) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
