/**
 * Sutra Central Design Token System
 * Brand identity: Warm Ivory canvas, Deep Ink typography, Terracotta-Vermilion primary accent.
 * Shared across Customer Web (Next.js), Admin Console (Next.js), and Customer Mobile (Expo RN).
 */

export const colors = {
  brand: {
    50: '#FFF4F0',
    100: '#FFE4DB',
    200: '#FFC5B3',
    300: '#FF9B7D',
    400: '#F06A43',
    500: '#D94E28',
    600: '#C84B28', // Primary interactive CTA (WCAG AA compliant with white text: 4.9:1)
    700: '#A3381B',
    800: '#842E18',
    900: '#6B2615',
  },
  neutral: {
    0: '#FFFFFF',
    50: '#FAF8F5', // Warm alabaster app canvas
    100: '#F4F0EA', // Elevated muted surface
    150: '#EAE4DC', // Subtle dividers & input fill
    200: '#DDD5CA', // Borders
    300: '#C4B9AB',
    400: '#9A8F82',
    500: '#72695E', // Secondary muted text (WCAG AA on #FAF8F5)
    600: '#575047', // Primary secondary copy
    700: '#3D3832',
    800: '#25221E',
    900: '#141311', // Deep ink primary text
  },
  semantic: {
    successBg: '#E9F7F1',
    successBorder: '#A9DFC8',
    successText: '#0F6243',
    successSolid: '#147A53',

    warningBg: '#FEF5E6',
    warningBorder: '#F3CF92',
    warningText: '#8C4E04',
    warningSolid: '#B96B08',

    dangerBg: '#FDECEC',
    dangerBorder: '#F7B7B7',
    dangerText: '#9E1F1F',
    dangerSolid: '#C52828',

    infoBg: '#EDF3FC',
    infoBorder: '#B7CEF2',
    infoText: '#1F3D75',
    infoSolid: '#2B4C8C',
  },
  integrationMode: {
    LIVE_PARTNER: { bg: '#E9F7F1', text: '#0F6243', border: '#A9DFC8', label: 'Live Partner' },
    SANDBOX: { bg: '#EDF3FC', text: '#1F3D75', border: '#B7CEF2', label: 'Sandbox Test' },
    DEMO: { bg: '#FEF5E6', text: '#8C4E04', border: '#F3CF92', label: 'Demo Fixture' },
    DEEPLINK: { bg: '#F4F0EA', text: '#3D3832', border: '#DDD5CA', label: 'External Handoff' },
    UNAVAILABLE: { bg: '#FDECEC', text: '#9E1F1F', border: '#F7B7B7', label: 'Unavailable' },
  },
} as const;

export const typography = {
  fontFamily: {
    display: '"Plus Jakarta Sans", "Inter", "Noto Sans Devanagari", "Noto Sans Malayalam", system-ui, sans-serif',
    sans: '"Inter", "Plus Jakarta Sans", "Noto Sans Devanagari", "Noto Sans Malayalam", system-ui, sans-serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  scale: {
    display: { size: 32, lineHeight: 38, weight: 700, letterSpacing: -0.6 },
    heading: { size: 24, lineHeight: 30, weight: 700, letterSpacing: -0.4 },
    title: { size: 18, lineHeight: 24, weight: 600, letterSpacing: -0.2 },
    subtitle: { size: 16, lineHeight: 22, weight: 600, letterSpacing: -0.1 },
    body: { size: 15, lineHeight: 22, weight: 400, letterSpacing: 0 },
    bodySmall: { size: 14, lineHeight: 20, weight: 400, letterSpacing: 0 },
    label: { size: 13, lineHeight: 18, weight: 600, letterSpacing: 0.1 },
    caption: { size: 12, lineHeight: 16, weight: 500, letterSpacing: 0.15 },
  },
} as const;

/** 8-point spacing scale (with 4px micro step) */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radii = {
  none: 0,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  pill: 9999,
} as const;

export const elevation = {
  none: 'none',
  sm: '0 1px 2px rgba(20, 19, 17, 0.05)',
  md: '0 4px 12px rgba(20, 19, 17, 0.07), 0 1px 3px rgba(20, 19, 17, 0.04)',
  lg: '0 12px 28px rgba(20, 19, 17, 0.10), 0 2px 6px rgba(20, 19, 17, 0.05)',
  sheet: '0 -8px 32px rgba(20, 19, 17, 0.12)',
} as const;

export const motion = {
  duration: {
    instant: 100,
    fast: 160,
    normal: 240,
    slow: 360,
  },
  easing: {
    standard: [0.2, 0.0, 0.0, 1.0] as const,
    emphasized: [0.16, 1.0, 0.3, 1.0] as const,
    exit: [0.4, 0.0, 1.0, 1.0] as const,
  },
} as const;

export const iconSizes = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
} as const;

export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;

export const touchTargetMinPx = 44;

export const designTokens = {
  colors,
  typography,
  spacing,
  radii,
  elevation,
  motion,
  iconSizes,
  breakpoints,
  touchTargetMinPx,
} as const;

/** Format integer paise (minor units) to Indian Rupee string using en-IN grouping */
export function formatInrFromMinor(amountMinor: number, currency = 'INR'): string {
  const major = amountMinor / 100;
  const hasPaise = amountMinor % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(major);
}
