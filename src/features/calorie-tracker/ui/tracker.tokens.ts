import type { ResolvedScheme } from '@shared/ui/theme/theme-context';

export interface TrackerTokens {
  bg: string;
  card: string;
  surfaceSoft: string;
  border: string;
  ink: string;
  inkMuted: string;
  inkInverse: string;
  ringTrack: string;
  protein: string;
  carbs: string;
  fat: string;
  streak: string;
  streakSoft: string;
  dayDone: string;
  danger: string;
  shadow: string;
  navBg: string;
}

export const TRACKER_TOKENS: Record<ResolvedScheme, TrackerTokens> = {
  light: {
    bg: '#F6F6F9',
    card: '#FFFFFF',
    surfaceSoft: '#EFEFF4',
    border: '#EAE8F0',
    ink: '#14121C',
    inkMuted: '#6E6A7C',
    inkInverse: '#FFFFFF',
    ringTrack: '#ECEAEF',
    protein: '#E0605A',
    carbs: '#E09A55',
    fat: '#5B8FDE',
    streak: '#F27D26',
    streakSoft: '#FFF3E6',
    dayDone: '#2E9E5B',
    danger: '#E34255',
    shadow: '#14121C',
    navBg: 'rgba(255, 255, 255, 0.96)',
  },
  dark: {
    bg: '#0D0C12',
    card: '#171622',
    surfaceSoft: '#222031',
    border: '#2A283C',
    ink: '#F6F5FA',
    inkMuted: '#A49FB8',
    inkInverse: '#14121C',
    ringTrack: '#2A283C',
    protein: '#E8746E',
    carbs: '#E8A866',
    fat: '#6FA0EB',
    streak: '#FB923C',
    streakSoft: '#2D1F12',
    dayDone: '#4ADE80',
    danger: '#F25C6E',
    shadow: '#000000',
    navBg: 'rgba(23, 22, 34, 0.96)',
  },
};
