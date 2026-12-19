import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { isApiError, queryKeys } from '@shared/api';
import { fixFoodScan } from '@entities/food-scan';
import { useJobStatus } from '@entities/job';

export type FixPhase = 'idle' | 'working' | 'done' | 'failed';

// Sends a correction for one meal scan and follows its job. When the job is done the scan is read again, so the new numbers show.
// failure is a code to explain (rate_limited, food_image_consent_required, and so on).
export function useFixFoodScan(id: string) {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | undefined>();
  const start = useMutation({
    mutationFn: (correction: string) => fixFoodScan(id, correction),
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
  const phase: FixPhase = failure ? 'failed' : done ? 'done' : start.isPending || jobId ? 'working' : 'idle';

  useEffect(() => {
    if (done) void queryClient.invalidateQueries({ queryKey: queryKeys.foodScan.detail(id) });
  }, [done, id, queryClient]);

  return {
    phase,
    failure,
    fix: (correction: string) => start.mutate(correction),
    reset: () => {
      start.reset();
      setJobId(undefined);
    },
  };
}
