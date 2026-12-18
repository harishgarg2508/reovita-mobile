import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { isApiError, queryKeys } from '@shared/api';
import { requestMoreFridgeIdeas } from '@entities/food-scan';
import { useJobStatus } from '@entities/job';

export type MoreIdeasPhase = 'idle' | 'working' | 'done' | 'failed';

// Asks for three more meal ideas for one fridge scan and follows its job. When the job is done the scan is read again, so the new ideas show.
// failure is a code to explain (rate_limited, no_new_ideas, and so on).
export function useMoreFridgeIdeas(id: string) {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | undefined>();
  const start = useMutation({
    mutationFn: () => requestMoreFridgeIdeas(id),
    onSuccess: (result) => setJobId(result.job_id),
  });
  const job = useJobStatus(jobId);

  const done = job.data?.status === 'done';
  const failure: string | null = start.isError
    ? isApiError(start.error)
      ? start.error.code
      : 'food_scan_failed'
    : job.data?.status === 'failed'
      ? (job.data.error_code ?? 'food_scan_failed')
      : job.isError
        ? 'food_scan_failed'
        : null;
  const phase: MoreIdeasPhase = failure ? 'failed' : done ? 'done' : start.isPending || jobId ? 'working' : 'idle';

  useEffect(() => {
    if (done) void queryClient.invalidateQueries({ queryKey: queryKeys.foodScan.detail(id) });
  }, [done, id, queryClient]);

  return {
    phase,
    failure,
    request: () => start.mutate(),
    reset: () => {
      start.reset();
      setJobId(undefined);
    },
  };
}
