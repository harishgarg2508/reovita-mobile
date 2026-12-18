import { useMutation, useQueryClient } from '@tanstack/react-query';

import { isApiError, queryKeys } from '@shared/api';
import { saveCaloriePlan, type DietaryPlanInput } from '@entities/calorie-tracker';

export type PlanPhase = 'idle' | 'working' | 'done' | 'failed';

// Saves the quiz answers and works out the calorie plan. The save is synchronous: when it succeeds the tracker is read again and shows the plan.
// failure is the server's code to explain (basics_missing, llm_consent_required, goal_not_suitable, and so on).
export function useCaloriePlanRequest() {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (input: DietaryPlanInput) => saveCaloriePlan(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.calorieTracker.root });
    },
  });

  const failure: string | null = save.isError ? (isApiError(save.error) ? save.error.code : 'plan_failed') : null;
  const phase: PlanPhase = failure ? 'failed' : save.isSuccess ? 'done' : save.isPending ? 'working' : 'idle';

  return {
    phase,
    failure,
    request: (input: DietaryPlanInput) => save.mutate(input),
    reset: () => save.reset(),
  };
}
