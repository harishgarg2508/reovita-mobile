import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { fetchDietaryPlanAnswers } from './calorie-tracker.api';

// The answers the current plan was made from, so the settings can show them. Null when there is no plan.
export function usePlanAnswers() {
  return useQuery({ queryKey: queryKeys.calorieTracker.plan(), queryFn: fetchDietaryPlanAnswers, staleTime: 0 });
}
