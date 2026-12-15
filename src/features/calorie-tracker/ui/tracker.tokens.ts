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
    bg: '#FFFFFF',
    card: '#FFFFFF',
    mint: '#EEF8F2',
    mintBadge: '#E6F5EC',
    surfaceSoft: '#F4F3F8',
    border: '#E8E6EF',
    ink: '#14121C',
    inkMuted: '#6E6A82',
    inkInverse: '#FFFFFF',
    accent: '#1F6F3F',
    accentSoft: '#E6F5EC',
    ringTrack: '#ECEAEF',
    danger: '#D6384B',
    shadow: '#14121C',
  },
  dark: {
    bg: '#0B0A12',
    card: '#16142A',
    mint: '#12261B',
    mintBadge: '#183626',
    surfaceSoft: '#22203A',
    border: '#2B2846',
    ink: '#FFFFFF',
    inkMuted: '#A9A3C8',
    inkInverse: '#0B0A12',
    accent: '#6FD08C',
    accentSoft: '#183626',
    ringTrack: '#2B2846',
    danger: '#FB7185',
    shadow: '#000000',
  },
};
