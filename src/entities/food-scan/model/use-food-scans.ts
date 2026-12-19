import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { deleteFoodScan, fetchFoodScan, fetchFoodScanPhoto, fetchFoodScans, saveFoodScanServings } from './food-scan.api';
import type { FoodScanKind } from './food-scan.types';

// My past scans of one kind, newest first.
export function useFoodScans(kind: FoodScanKind, limit = 20) {
  return useQuery({ queryKey: queryKeys.foodScan.list(kind, limit), queryFn: () => fetchFoodScans(kind, limit), staleTime: 0 });
}

// My past scans of one kind, a page at a time: each page is limit scans, and the next page is read when the screen asks for it.
export function useInfiniteFoodScans(kind: FoodScanKind, limit: number) {
  return useInfiniteQuery({
    queryKey: queryKeys.foodScan.pages(kind, limit),
    queryFn: ({ pageParam }) => fetchFoodScans(kind, limit, pageParam),
    initialPageParam: undefined as string | undefined,
    // A full page means there may be more; the next page starts after the oldest scan shown.
    getNextPageParam: (last) => (last.length === limit ? last[last.length - 1].created_at : undefined),
    staleTime: 0,
  });
}

// Saves the servings of a meal scan. The scan and the lists of scans are read again after.
export function useSaveFoodScanServings(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (servings: number) => saveFoodScanServings(id, servings),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.foodScan.root }),
  });
}

// One scan. Its answer never changes, so it is kept.
export function useFoodScan(id: string) {
  return useQuery({ queryKey: queryKeys.foodScan.detail(id), queryFn: () => fetchFoodScan(id), enabled: id.length > 0, staleTime: Infinity, retry: false });
}

// The photo of a scan. Its picture never changes, so it is kept.
export function useFoodScanPhoto(id: string, enabled: boolean) {
  return useQuery({ queryKey: queryKeys.foodScan.photo(id), queryFn: () => fetchFoodScanPhoto(id), enabled: enabled && id.length > 0, staleTime: Infinity, gcTime: 30 * 60 * 1000, retry: false });
}

export function useDeleteFoodScan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteFoodScan,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.foodScan.root }),
  });
}
