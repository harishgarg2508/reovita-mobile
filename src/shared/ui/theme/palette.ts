import { useResolvedScheme, type ResolvedScheme } from './theme-context';

// One palette per theme. Screens read the colours from here, so one toggle changes the whole app.
export const PALETTES = {
  light: {
    bg: '#FFFFFF',
    surface: '#F7F6FD',
    card: '#FFFFFF',
    border: '#D9D6EA',
    text: '#171717',
    textStrong: '#14121C',
    muted: '#6E6A82',
    accent: '#1F6F3F',
    // Filled buttons. Dark mode uses a deep green so white text reads on it.
    buttonFill: '#1F6F3F',
    onAccent: '#FFFFFF',
    accentSoft: '#E6F2EA',
    lime: '#B8F000',
    red: '#E34255',
    redSoft: '#FDEEF0',
    input: '#FFFFFF',
  },
  dark: {
    bg: '#0F1115',
    surface: '#14171C',
    card: '#181B20',
    border: '#2A2E37',
    text: '#FFFFFF',
    textStrong: '#FFFFFF',
    muted: '#9CA3AF',
    accent: '#6FD08C',
    buttonFill: '#1B2E24',
    onAccent: '#0F1115',
    accentSoft: '#21252C',
    lime: '#D4FF3F',
    red: '#E34255',
    redSoft: '#2C161B',
    input: '#1E2228',
  },
} as const;

export type Palette = (typeof PALETTES)[ResolvedScheme];

// The palette for the theme the user chose (or the system setting).
export function usePalette(): Palette {
  return PALETTES[useResolvedScheme()];
}
