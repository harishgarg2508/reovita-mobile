import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { fetchCaloriePlan } from './calorie-tracker.api';

// The calorie plan (goal, diet, focus and targets). Null when no plan has been saved yet.
export function usePlanAnswers() {
  return useQuery({ queryKey: queryKeys.calorieTracker.plan(), queryFn: fetchCaloriePlan, staleTime: 0 });
}
