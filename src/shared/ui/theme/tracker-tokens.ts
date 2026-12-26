import type { ResolvedScheme } from '@shared/ui/theme/theme-context';

export interface TrackerTokens {
  bg: string;
  card: string;
  mint: string;
  mintBadge: string;
  surfaceSoft: string;
  border: string;
  ink: string;
  inkMuted: string;
  inkInverse: string;
  accent: string;
  accentSoft: string;
  ringTrack: string;
  danger: string;
  shadow: string;
}

export const TRACKER_TOKENS: Record<ResolvedScheme, TrackerTokens> = {
  light: {
    bg: '#F6F1E7',
    card: '#FBF8F1',
    mint: '#EEF5EE',
    mintBadge: '#E6F5EC',
    surfaceSoft: '#EFE8D8',
    border: '#DDD3BF',
    ink: '#14121C',
    inkMuted: '#6E6A82',
    inkInverse: '#FFFFFF',
    accent: '#1F6F3F',
    accentSoft: '#E6F5EC',
    ringTrack: '#DDD3BF',
    danger: '#D6384B',
    shadow: '#14121C',
  },
  dark: {
    bg: '#0F1115',
    card: '#181B20',
    mint: '#16261E',
    mintBadge: '#1C2E24',
    surfaceSoft: '#21252C',
    border: '#2A2E37',
    ink: '#FFFFFF',
    inkMuted: '#9CA3AF',
    inkInverse: '#0F1115',
    accent: '#6FD08C',
    accentSoft: '#1C2E24',
    ringTrack: '#2A2E37',
    danger: '#FB7185',
    shadow: '#000000',
  },
};
