import { useMemo } from 'react';

import { useResolvedScheme, type ResolvedScheme } from './theme-context';

// Colours for forms and onboarding screens, one set per theme. Screens read them through useFormColors, so the
// onboarding steps follow the app's light/dark choice. Names say what the colour is for, not what it looks like.
const LIGHT = {
  bg: '#FFFFFF',
  card: '#FFFFFF',
  surfaceAlt: '#F1EDF7',
  border: '#E5E0EC',
  border2: '#D9D4EA',
  text: '#242032',
  textStrong: '#1B152B',
  muted: '#655F74',
  placeholder: '#9185AA',
  accent: '#1F6F3F',
  accentFill: '#1F6F3F',
  accentSoft: '#E8F8CE',
  onAccent: '#FFFFFF',
  onSoft: '#2E4D00',
  error: '#C22F43',
  warnBg: '#FFF1D6',
  warnText: '#8A5A00',
  disabledIcon: '#C5BDD4',
  warnBorder: '#F3D9A4',
  errorBorder: '#F9CBD2',
};

const DARK: typeof LIGHT = {
  bg: '#0F1115',
  card: '#181B20',
  surfaceAlt: '#21252C',
  border: '#2A2E37',
  border2: '#373C47',
  text: '#F4F5F7',
  textStrong: '#FFFFFF',
  muted: '#9CA3AF',
  placeholder: '#7C8492',
  accent: '#6FD08C',
  accentFill: '#2E8B57',
  accentSoft: '#1A2E23',
  onAccent: '#FFFFFF',
  onSoft: '#BFF5CF',
  error: '#FF6B7D',
  warnBg: '#332712',
  warnText: '#F5C26B',
  disabledIcon: '#4B5260',
  warnBorder: '#543F1B',
  errorBorder: '#57222B',
};

export type FormColors = typeof LIGHT;

export const FORM_COLORS: Record<ResolvedScheme, FormColors> = { light: LIGHT, dark: DARK };

// The colours for the theme in use. The same object is returned until the theme changes.
export function useFormColors(): FormColors {
  const scheme = useResolvedScheme();
  return useMemo(() => FORM_COLORS[scheme], [scheme]);
}
