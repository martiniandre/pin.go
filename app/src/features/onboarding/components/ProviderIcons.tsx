import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { theme } from '@/shared/theme/tokens';

export function AppleIcon({ color = theme.colors.appleForeground }: { color?: string }) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill={color}>
      <Path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9s-1.9-.9-3.1-.8c-1.6 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3.1.7 2-1.1 2.8-2.3c.9-1.3 1.2-2.5 1.3-2.6-.1 0-2.5-1-2.5-3.8zM14.1 5.8c.6-.8 1.1-1.8 1-2.8-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.7-1 2.7 1 .1 2.1-.5 2.7-1.3z" />
    </Svg>
  );
}

export function GoogleIcon() {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24">
      <Path
        fill={theme.colors.googleBlue}
        d="M22 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.6a4.8 4.8 0 0 1-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.5z"
      />
      <Path
        fill={theme.colors.googleGreen}
        d="M12 22c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.8-4.3H2.7v2.7A10 10 0 0 0 12 22z"
      />
      <Path
        fill={theme.colors.googleYellow}
        d="M6.2 13.6a6 6 0 0 1 0-3.8V7.1H2.7a10 10 0 0 0 0 9.2z"
      />
      <Path
        fill={theme.colors.googleRed}
        d="M12 6c1.5 0 2.9.5 4 1.5l3-3A10 10 0 0 0 2.7 7.1l3.5 2.7C7 7.8 9.3 6 12 6z"
      />
    </Svg>
  );
}

export function MailIcon({ color = theme.colors.foreground }: { color?: string }) {
  return (
    <Svg width={theme.sizes.iconMd} height={theme.sizes.iconMd} viewBox="0 0 24 24" fill="none">
      <Rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="2"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3 7l9 6 9-6"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ShieldIcon({ color = theme.colors.foreground }: { color?: string }) {
  return (
    <Svg
      width={theme.sizes.iconBody}
      height={theme.sizes.iconBody}
      viewBox="0 0 24 24"
      fill="none"
    >
      <Path
        d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"
        stroke={color}
        strokeWidth={theme.sizes.borderWidthSelected}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
