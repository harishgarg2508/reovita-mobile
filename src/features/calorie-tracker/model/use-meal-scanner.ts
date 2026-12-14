import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { startFoodScan, type ScanPhoto } from '@entities/food-scan';
import { useJobStatus } from '@entities/job';
import { isApiError, queryKeys } from '@shared/api';

export type MealScanPhase = 'idle' | 'working' | 'done' | 'failed';

export function useMealScanner() {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | undefined>();
  const start = useMutation({
    mutationFn: (photo: ScanPhoto) => startFoodScan('meal', photo),
    onSuccess: (result) => setJobId(result.job_id),
  });
  const job = useJobStatus(jobId);

  const done = job.data?.status === 'done';
  const scanId = done ? String(job.data?.result?.scan_id ?? '') || undefined : undefined;
  const failure: string | null = start.isError
    ? isApiError(start.error)
      ? start.error.code
      : 'food_scan_failed'
    : job.data?.status === 'failed'
      ? (job.data.error_code ?? 'food_scan_failed')
      : job.isError
        ? 'food_scan_failed'
        : null;
  const phase: MealScanPhase = failure ? 'failed' : done ? 'done' : start.isPending || jobId ? 'working' : 'idle';

  useEffect(() => {
    if (scanId) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.foodScan.list('meal') });
      void queryClient.invalidateQueries({ queryKey: queryKeys.calorieTracker.root });
    }
  }, [scanId, queryClient]);

  return {
    phase,
    scanId,
    failure,
    scan: (photo: ScanPhoto) => start.mutate(photo),
    reset: () => {
      start.reset();
      setJobId(undefined);
    },
  };
}
