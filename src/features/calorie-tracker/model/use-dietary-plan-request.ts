import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { isApiError, queryKeys } from '@shared/api';
import { requestDietaryPlan, type DietaryPlanInput } from '@entities/calorie-tracker';
import { useJobStatus } from '@entities/job';

export type PlanPhase = 'idle' | 'working' | 'done' | 'failed';

// Sends the quiz answers and follows the job that works out the daily plan. When it is done the tracker is read again, and it shows the plan.
// failure is a code to explain (basics_missing, llm_consent_required, goal_not_suitable, and so on).
export function useDietaryPlanRequest() {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | undefined>();
  const start = useMutation({
    mutationFn: (input: DietaryPlanInput) => requestDietaryPlan(input),
    onSuccess: (result) => setJobId(result.job_id),
  });
  const job = useJobStatus(jobId);

  const done = job.data?.status === 'done';
  const failure: string | null = start.isError
    ? isApiError(start.error)
      ? start.error.code
      : 'plan_failed'
    : job.data?.status === 'failed'
      ? (job.data.error_code ?? 'plan_failed')
      : job.isError
        ? 'plan_failed'
        : null;
  const phase: PlanPhase = failure ? 'failed' : done ? 'done' : start.isPending || jobId ? 'working' : 'idle';

  useEffect(() => {
    if (done) void queryClient.invalidateQueries({ queryKey: queryKeys.calorieTracker.root });
  }, [done, queryClient]);

  return {
    phase,
    failure,
    request: (input: DietaryPlanInput) => start.mutate(input),
    reset: () => {
      start.reset();
      setJobId(undefined);
    },
  };
}
