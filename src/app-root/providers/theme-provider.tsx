import * as NavigationBar from 'expo-navigation-bar';
import * as SystemUI from 'expo-system-ui';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type PropsWithChildren } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { selectThemeMode } from '@entities/preferences';
import { PALETTES } from '@shared/ui/theme/palette';
import { ThemeSchemeProvider, type ResolvedScheme } from '@shared/ui/theme/theme-context';

import { useAppSelector } from '../store';

const APP_LIGHT_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: PALETTES.light.bg,
    card: PALETTES.light.card,
    border: PALETTES.light.border,
    primary: PALETTES.light.accent,
    text: PALETTES.light.text,
  },
};

const APP_DARK_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: PALETTES.dark.bg,
    card: PALETTES.dark.card,
    border: PALETTES.dark.border,
    primary: PALETTES.dark.accent,
    text: PALETTES.dark.text,
  },
};

// Resolves the user's theme choice (system, light or dark) and provides it to navigation and shared UI.
export function ThemeBridge({ children }: PropsWithChildren) {
  const mode = useAppSelector(selectThemeMode);
  const system = useColorScheme();
  const scheme: ResolvedScheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;

  // Android: the system navigation bar takes the app background, with icons that stay readable on it.
  // The bar is drawn edge to edge, so the resapp background shows through it; the icons are switched to suit the scheme.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void SystemUI.setBackgroundColorAsync(PALETTES[scheme].bg);
    NavigationBar.setStyle(scheme === 'dark' ? 'light' : 'dark');
  }, [scheme]);

  return (
    <ThemeSchemeProvider value={scheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <ThemeProvider value={scheme === 'dark' ? APP_DARK_THEME : APP_LIGHT_THEME}>{children}</ThemeProvider>
    </ThemeSchemeProvider>
  );
}
