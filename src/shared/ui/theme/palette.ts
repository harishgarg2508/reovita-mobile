import { useResolvedScheme, type ResolvedScheme } from './theme-context';

// One palette per theme. Screens read the colours from here, so one toggle changes the whole app.
export const PALETTES = {
  light: {
    bg: '#FFFFFF',
    surface: '#F4F9F6',
    card: '#FFFFFF',
    border: '#DCE8E1',
    text: '#191C24',
    textStrong: '#141917',
    muted: '#596170',
    accent: '#226B4B',
    // Filled buttons. Dark mode uses a deep green so white text reads on it.
    buttonFill: '#226B4B',
    onAccent: '#FFFFFF',
    accentSoft: '#E1F2E8',
    lime: '#B8F000',
    red: '#E34255',
    redSoft: '#FDEEF0',
    input: '#FFFFFF',
    // Home Mint / Emerald atmospheric & gradient card tokens
    canvasBg: '#16382E',
    heroBg: '#FFFFFF',
    heroBorder: '#E2EBE5',
    cardGradStart: '#356D59',
    cardGradMid: '#234C3E',
    cardGradEnd: '#19392F',
    cardGlassBorder: 'rgba(167, 243, 208, 0.26)',
    cardSheen: 'rgba(255, 255, 255, 0.22)',
    cardText: '#F5FAF7',
    cardMuted: 'rgba(229, 244, 235, 0.78)',
    chipBg: 'rgba(255, 255, 255, 0.16)',
    chipIcon: '#E6F7EE',
    orbPrimary: 'rgba(167, 243, 208, 0.18)',
    orbSecondary: 'rgba(255, 255, 255, 0.10)',
  },
  dark: {
    bg: '#0D1916',
    surface: '#14211D',
    card: '#161B1A',
    border: '#242D2A',
    text: '#F3F7F5',
    textStrong: '#FFFFFF',
    muted: '#93A8A0',
    accent: '#6FD08C',
    buttonFill: '#1B2E24',
    onAccent: '#0D1916',
    accentSoft: '#1F2D28',
    lime: '#D4FF3F',
    red: '#E34255',
    redSoft: '#2C161B',
    input: '#1A2421',
    // Home Mint / Emerald atmospheric & gradient card tokens
    canvasBg: '#091411',
    heroBg: '#161B1A',
    heroBorder: '#242D2A',
    cardGradStart: '#1E3C32',
    cardGradMid: '#132821',
    cardGradEnd: '#0C1A15',
    cardGlassBorder: 'rgba(111, 208, 140, 0.20)',
    cardSheen: 'rgba(167, 243, 208, 0.14)',
    cardText: '#F5FAF7',
    cardMuted: 'rgba(229, 244, 235, 0.78)',
    chipBg: 'rgba(255, 255, 255, 0.14)',
    chipIcon: '#E6F7EE',
    orbPrimary: 'rgba(111, 208, 140, 0.14)',
    orbSecondary: 'rgba(45, 212, 191, 0.08)',
  },
} as const;

export type Palette = (typeof PALETTES)[ResolvedScheme];

// The palette for the theme the user chose (or the system setting).
export function usePalette(): Palette {
  return PALETTES[useResolvedScheme()];
}
