import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { isApiError, queryKeys } from '@shared/api';
import { fetchDietaryAlternative, requestDietaryAlternative, type DietaryChartResponse } from '@entities/dietary-chart';
import { useJobStatus } from '@entities/job';

// Asks for another option for one meal of a chart and follows the job that makes it. When it is done the charts are read again.
// failure is the code to explain (alternatives_limit, llm_consent_required, and so on); activeSlot is the meal being worked on.
export function useDietaryAlternative(chartId: string) {
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | undefined>();
  const [activeSlot, setActiveSlot] = useState<string | null>(null);
  const start = useMutation({
    mutationFn: (input: { slot: string; source: 'ai' | 'fridge' }) => requestDietaryAlternative(chartId, input.slot, input.source),
    onSuccess: (result) => setJobId(result.job_id),
  });
  const job = useJobStatus(jobId);

  const done = job.data?.status === 'done';
  const failure: string | null = start.isError
    ? isApiError(start.error)
      ? start.error.code
      : 'alternative_failed'
    : job.data?.status === 'failed'
      ? (job.data.error_code ?? 'alternative_failed')
      : job.isError
        ? 'alternative_failed'
        : null;
  const working = !failure && !done && (start.isPending || !!jobId);

  // When the option is ready, only that meal is read and put into the chart already on screen. The rest of the chart is not read again.
  useEffect(() => {
    if (!done || !activeSlot) return;
    fetchDietaryAlternative(chartId, activeSlot)
      .then((view) => {
        const merge = (old: DietaryChartResponse | undefined) =>
          old && old.id === chartId
            ? {
                ...old,
                chart: {
                  ...old.chart,
                  alternatives: { ...(old.chart.alternatives ?? {}), ...(view.option ? { [activeSlot]: view.option } : {}) },
                  alternatives_used: view.alternatives_used,
                },
              }
            : old;
        queryClient.setQueryData<DietaryChartResponse | undefined>(queryKeys.dietaryChart.latest(), merge);
        queryClient.setQueryData<DietaryChartResponse | undefined>(queryKeys.dietaryChart.detail(chartId), merge);
      })
      .catch(() => void queryClient.invalidateQueries({ queryKey: queryKeys.dietaryChart.root }));
  }, [done, activeSlot, chartId, queryClient]);

  return {
    working,
    failure,
    activeSlot,
    ask: (slot: string, source: 'ai' | 'fridge' = 'ai') => {
      setActiveSlot(slot);
      setJobId(undefined);
      start.reset();
      start.mutate({ slot, source });
    },
  };
}
