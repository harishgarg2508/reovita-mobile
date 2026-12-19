import type { ResolvedScheme } from '@shared/ui/theme/theme-context';

export interface FitMeTokens {
  canvasTop: string;
  canvasMid: string;
  canvasBottom: string;
  surfacePill: string;
  surfaceButton: string;
  surfaceCard: string;
  surfaceCount: string;
  surfaceCountOnActive: string;
  borderSoft: string;
  handle: string;
  ink: string;
  inkMuted: string;
  inkSelectedBg: string;
  inkSelectedFg: string;
  accent: string;
  accentPressed: string;
  onAccent: string;
  onPhoto: string;
  onPhotoMuted: string;
  glassDark: string;
  scrimTop: string;
  scrimMid: string;
  scrimBottom: string;
  shadow: string;
}

export const FIT_ME_TOKENS: Record<ResolvedScheme, FitMeTokens> = {
  light: {
    canvasTop: '#FCE6EE',
    canvasMid: '#F5EDF8',
    canvasBottom: '#FCF0F4',
    surfacePill: 'rgba(255, 255, 255, 0.78)',
    surfaceButton: 'rgba(255, 255, 255, 0.92)',
    surfaceCard: 'rgba(255, 255, 255, 0.84)',
    surfaceCount: 'rgba(232, 224, 236, 0.9)',
    surfaceCountOnActive: '#FFFFFF',
    borderSoft: 'rgba(255, 255, 255, 0.88)',
    handle: 'rgba(28, 22, 34, 0.18)',
    ink: '#15131A',
    inkMuted: '#665E70',
    inkSelectedBg: '#15131A',
    inkSelectedFg: '#FFFFFF',
    accent: '#F54B64',
    accentPressed: '#DF3C54',
    onAccent: '#FFFFFF',
    onPhoto: '#FFFFFF',
    onPhotoMuted: 'rgba(255, 255, 255, 0.88)',
    glassDark: 'rgba(22, 18, 28, 0.56)',
    scrimTop: 'rgba(18, 12, 22, 0.12)',
    scrimMid: 'rgba(18, 12, 22, 0.36)',
    scrimBottom: 'rgba(14, 10, 18, 0.78)',
    shadow: '#1E1220',
  },
  dark: {
    canvasTop: '#1A131E',
    canvasMid: '#15111B',
    canvasBottom: '#18111B',
    surfacePill: 'rgba(255, 255, 255, 0.08)',
    surfaceButton: 'rgba(255, 255, 255, 0.12)',
    surfaceCard: 'rgba(255, 255, 255, 0.07)',
    surfaceCount: 'rgba(255, 255, 255, 0.14)',
    surfaceCountOnActive: '#15131A',
    borderSoft: 'rgba(255, 255, 255, 0.12)',
    handle: 'rgba(255, 255, 255, 0.24)',
    ink: '#F7F3FA',
    inkMuted: '#B2A8BE',
    inkSelectedBg: '#F7F3FA',
    inkSelectedFg: '#15131A',
    accent: '#F54B64',
    accentPressed: '#DF3C54',
    onAccent: '#FFFFFF',
    onPhoto: '#FFFFFF',
    onPhotoMuted: 'rgba(255, 255, 255, 0.88)',
    glassDark: 'rgba(14, 10, 18, 0.68)',
    scrimTop: 'rgba(10, 8, 14, 0.18)',
    scrimMid: 'rgba(10, 8, 14, 0.42)',
    scrimBottom: 'rgba(8, 6, 12, 0.84)',
    shadow: '#000000',
  },
};

export const FIT_ME_SPACE = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
} as const;

export const FIT_ME_RADIUS = {
  sm: 12,
  md: 16,
  lg: 20,
  card: 24,
  pill: 999,
} as const;
