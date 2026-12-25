import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { api } from '@shared/api';

import { estimateBiologicalAge, type BiologicalAgeResult } from './estimate-biological-age';

// The saved values for one onboarding step. Same query keys as the profile screens, so the cache is shared.
function useSavedStep(step: 1 | 3) {
  return useQuery({
    queryKey: ['onboarding', 'step', step] as const,
    queryFn: async (): Promise<Record<string, unknown>> => {
      const { data } = await api.get<Record<string, unknown>>(`/v1/onboarding/steps/${step}`);
      const inner = (data as { data?: unknown }).data;
      return inner && typeof inner === 'object' ? (inner as Record<string, unknown>) : data;
    },
    staleTime: 0,
  });
}

// The server sends decimals (sleep) as strings such as "7.50", so numeric strings are read too.
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

export function useBiologicalAge(): { result: BiologicalAgeResult | null; isLoading: boolean } {
  const basics = useSavedStep(1);
  const lifestyle = useSavedStep(3);
  const b = basics.data ?? {};
  const l = lifestyle.data ?? {};

  const result = useMemo(
    () =>
      estimateBiologicalAge({
        birthYear: num(b.birth_year),
        heightCm: num(b.height_cm),
        weightKg: num(b.weight_kg),
        sleepHours: num(l.sleep),
        stress: num(l.stress),
        smoking: str(l.smoking),
        alcohol: str(l.alcohol),
        exercise: str(l.exercise),
        activityLevel: str(l.activity_level),
      }),
    [b.birth_year, b.height_cm, b.weight_kg, l.sleep, l.stress, l.smoking, l.alcohol, l.exercise, l.activity_level],
  );

  return { result, isLoading: basics.isLoading || lifestyle.isLoading };
}
