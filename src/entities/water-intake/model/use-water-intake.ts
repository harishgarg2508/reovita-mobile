import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { fetchWaterDay, fetchWaterHistory, saveWaterDay, type WaterDay } from './water-intake.api';

export function useWaterDay(day: string) {
  return useQuery({ queryKey: queryKeys.waterIntake.day(day), queryFn: () => fetchWaterDay(day), staleTime: 30_000 });
}

export function useWaterHistory(limit = 14) {
  return useQuery({ queryKey: queryKeys.waterIntake.history(limit), queryFn: () => fetchWaterHistory(limit), staleTime: 30_000 });
}

// Saves a day's marks. The new marks show at once, and the day and history are refreshed after the save.
export function useSaveWaterDay(day: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (chunks: boolean[]) => saveWaterDay(day, chunks),
    onMutate: async (chunks) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.waterIntake.day(day) });
      const previous = queryClient.getQueryData<WaterDay>(queryKeys.waterIntake.day(day));
      queryClient.setQueryData<WaterDay>(queryKeys.waterIntake.day(day), {
        day,
        chunks,
        taken_count: chunks.filter(Boolean).length,
        total: chunks.length,
      });
      return { previous };
    },
    onError: (_error, _chunks, context) => {
      if (context?.previous) queryClient.setQueryData(queryKeys.waterIntake.day(day), context.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.waterIntake.root });
    },
  });
}
