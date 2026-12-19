import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { fetchDietaryChart, fetchDietaryChartById, fetchDietaryHistory } from './dietary-chart.api';

// The newest chart, or null when none has been made.
export function useDietaryChart() {
  return useQuery({ queryKey: queryKeys.dietaryChart.latest(), queryFn: fetchDietaryChart, staleTime: 60_000 });
}

// One chart a day, newest first, up to limit days.
export function useDietaryHistory(limit = 60) {
  return useQuery({
    queryKey: [...queryKeys.dietaryChart.history(), limit],
    queryFn: () => fetchDietaryHistory(limit),
    staleTime: 60_000,
  });
}

// The chart made on one day. Off until an id is given.
export function useDietaryChartById(id: string | null) {
  return useQuery({
    queryKey: queryKeys.dietaryChart.detail(id ?? ''),
    queryFn: () => fetchDietaryChartById(id ?? ''),
    enabled: !!id,
    staleTime: 60_000,
  });
}
