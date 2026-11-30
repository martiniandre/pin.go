export const colors = {
  primary: '#0B6BCB',
  primaryHover: '#0959AA',
  primarySoft: '#E3F0FC',
  primarySoftForeground: '#0A4F96',
  link: '#0B5FB4',
  background: '#F5F8FB',
  surface: '#FFFFFF',
  foreground: '#14202E',
  mutedForeground: '#556070',
  border: '#D9E2EC',
  borderSubtle: '#E1E8F0',
  inputBorder: '#7D8AA0',
  heart: '#E5534B',
  heartEmpty: '#7D839A',
  successSoft: '#DDF3E7',
  successForeground: '#14532D',
  premiumSoft: '#FFF1CC',
  premiumForeground: '#5A3D00',
  warningSoft: '#FFF4DB',
  warningForeground: '#4A3410',
  destructive: '#B42318',
  disabled: '#E4E9EF',
  disabledForeground: '#5B6676',
  petFill: '#5BB8F5',
  petStroke: '#1E3A5F',
  petColors: {
    blue: '#5BB8F5',
    teal: '#5FD0C0',
    lilac: '#B49CF2',
    orange: '#F7B96B',
  },
} as const;

export const spacing = {
  xxs: 4,
  xs: 6,
  sm: 8,
  smd: 10,
  md: 12,
  mlg: 14,
  lg: 16,
  xl: 18,
  xxl: 20,
  screenHorizontal: 24,
  safeTop: 59,
  safeBottom: 34,
} as const;

export const radii = {
  input: 14,
  button: 16,
  cardSm: 18,
  cardMd: 20,
  card: 24,
  sheet: 28,
  chip: 999,
} as const;

export const sizes = {
  minTouchTarget: 44,
  primaryButtonMinHeight: 56,
  logButtonMinHeight: 72,
  tabBarHeight: 84,
} as const;

export const typography = {
  screenTitle: { fontSize: 26, lineHeight: 32, fontWeight: '800' as const },
  sectionTitle: { fontSize: 20, lineHeight: 26, fontWeight: '800' as const },
  largeNumber: { fontSize: 32, lineHeight: 38, fontWeight: '800' as const },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' as const },
  bodyMedium: { fontSize: 15, lineHeight: 22, fontWeight: '600' as const },
  bodyBold: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const },
  label: { fontSize: 14, lineHeight: 18, fontWeight: '700' as const },
  step: { fontSize: 13, lineHeight: 16, fontWeight: '800' as const, letterSpacing: 0.6 },
} as const;

export const theme = {
  colors,
  spacing,
  radii,
  sizes,
  typography,
} as const;

export type Theme = typeof theme;
