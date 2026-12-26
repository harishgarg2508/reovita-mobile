import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { isApiError, queryKeys } from '@shared/api';
import { requestDietaryChart, type DietaryChartRequest } from '@entities/dietary-chart';
import { useJobStatus } from '@entities/job';

export type ChartPhase = 'idle' | 'working' | 'done' | 'failed';

// Asks for today's chart from the calorie plan's answers and follows the job that makes it. When it is done the charts are read again.
// failure is the code to explain (goal_not_suitable, llm_consent_required, rate_limited, and so on).
export function useDietaryChartRequest() {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | undefined>();
  const start = useMutation({
    mutationFn: (input: DietaryChartRequest) => requestDietaryChart(input),
    onSuccess: (result) => setJobId(result.job_id),
  });
  const job = useJobStatus(jobId);

  const done = job.data?.status === 'done';
  const failure: string | null = start.isError
    ? isApiError(start.error)
      ? start.error.code
      : 'chart_failed'
    : job.data?.status === 'failed'
      ? (job.data.error_code ?? 'chart_failed')
      : job.isError
        ? 'chart_failed'
        : null;
  const phase: ChartPhase = failure ? 'failed' : done ? 'done' : start.isPending || jobId ? 'working' : 'idle';

  useEffect(() => {
    if (done) void queryClient.invalidateQueries({ queryKey: queryKeys.dietaryChart.root });
  }, [done, queryClient]);

  return {
    phase,
    failure,
    request: (input: DietaryChartRequest) => start.mutate(input),
    reset: () => {
      start.reset();
      setJobId(undefined);
    },
  };
}
