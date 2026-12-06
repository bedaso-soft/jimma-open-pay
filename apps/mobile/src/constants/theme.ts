import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#102A43',
    background: '#F4F7FA',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E6F2F3',
    textSecondary: '#64748B',
    primary: '#087E8B',
    primaryLight: '#DDF1F2',
    onPrimary: '#FFFFFF',
    success: '#16A085',
    successText: '#0B6B58',
    warning: '#D98A00',
    warningText: '#8A5300',
    danger: '#DC5252',
    dangerText: '#B42318',
    test: '#7C3AED',
    testText: '#5B21B6',
    border: '#E2E8F0',
    muted: '#94A3B8',
  },
  dark: {
    text: '#F1F5F9',
    background: '#0B1724',
    backgroundElement: '#142536',
    backgroundSelected: '#1C3948',
    textSecondary: '#A7B6C6',
    primary: '#35B6BD',
    primaryLight: '#193D43',
    // White on the dark-mode teal is only ~2.5:1, so buttons use navy text.
    onPrimary: '#0B1724',
    success: '#45C7A0',
    successText: '#45C7A0',
    warning: '#F2B84B',
    warningText: '#F2B84B',
    danger: '#F07171',
    dangerText: '#F07171',
    test: '#A78BFA',
    testText: '#C4B5FD',
    border: '#294052',
    muted: '#8294A7',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 48,
  seven: 64,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const BottomTabInset = Platform.select({
  ios: 50,
  android: 80,
}) ?? 0;

export const MaxContentWidth = 800;
