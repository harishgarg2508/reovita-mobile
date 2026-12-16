import type { Ionicons } from '@expo/vector-icons';

export type QuickAccessIcon = React.ComponentProps<typeof Ionicons>['name'];

export type QuickAccessId = 'bmi' | 'health-log' | 'vitals' | 'move' | 'calorie-tracker' | 'recent-reports' | 'scan-fridge' | 'social' | 'fit-me' | 'medication-check' | 'briefing';

export type QuickAccessItem = {
  id: QuickAccessId;
  title: string;
  subtitle: string;
  icon: QuickAccessIcon;
  route: string;
  // A Premium feature: a free account is sent to the plan screen instead.
  premium?: boolean;
  // Hidden on the family view and offline, as the dashboard already does for these tiles.
  hideWhenFamily?: boolean;
  hideWhenOffline?: boolean;
};

// At most this many tiles show on the dashboard at one time.
export const QUICK_ACCESS_LIMIT = 4;

export const QUICK_ACCESS_ITEMS: QuickAccessItem[] = [
  { id: 'health-log', title: 'Health log', subtitle: 'Your health entries', icon: 'journal-outline', route: '/(app)/medical-history' },
  { id: 'vitals', title: 'Vitals', subtitle: 'Blood pressure and weight', icon: 'pulse-outline', route: '/(app)/measurements' },
  { id: 'bmi', title: 'BMI', subtitle: 'Healthy weight range', icon: 'accessibility-outline', route: '/onboarding/step-1?edit=true' },
  { id: 'move', title: 'Move', subtitle: 'Your steps and daily habits', icon: 'walk-outline', route: '/(app)/move', hideWhenFamily: true, hideWhenOffline: true },
  { id: 'calorie-tracker', title: 'Calorie tracker', subtitle: 'Plan, log and track calories', icon: 'flame-outline', route: '/(app)/calorie-tracker', premium: true, hideWhenFamily: true, hideWhenOffline: true },
  { id: 'recent-reports', title: 'Recent reports', subtitle: 'Your uploaded reports', icon: 'document-text-outline', route: '/(app)/reports/list' },
  { id: 'scan-fridge', title: 'Scan my fridge', subtitle: 'Simple meals to cook', icon: 'nutrition-outline', route: '/(app)/fridge-scan', premium: true },

  { id: 'social', title: 'Social', subtitle: 'Share and cheer others on', icon: 'people-outline', route: '/social', hideWhenFamily: true, hideWhenOffline: true },
  { id: 'fit-me', title: 'Fit me', subtitle: 'Workouts and training plans', icon: 'barbell-outline', route: '/(app)/fit-me', hideWhenFamily: true, hideWhenOffline: true },
  { id: 'medication-check', title: 'Medication check', subtitle: 'Check your medicines for interactions', icon: 'medkit-outline', route: '/(app)/medication-interactions', hideWhenOffline: true },
  { id: 'briefing', title: 'Environmental briefing', subtitle: 'Air quality and weather for today', icon: 'earth-outline', route: '/(app)/briefings', premium: true, hideWhenOffline: true },
];

// Matches the original dashboard bento: Health log large, Move above Vitals, Calorie tracker full width.
export const DEFAULT_QUICK_ACCESS: QuickAccessId[] = ['health-log', 'move', 'vitals', 'calorie-tracker'];

export function quickAccessItem(id: QuickAccessId): QuickAccessItem | undefined {
  return QUICK_ACCESS_ITEMS.find((item) => item.id === id);
}

export function isQuickAccessId(value: unknown): value is QuickAccessId {
  return QUICK_ACCESS_ITEMS.some((item) => item.id === value);
}
