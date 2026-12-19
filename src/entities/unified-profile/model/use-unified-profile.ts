import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@shared/api';

import { fetchProfile, fetchProfileUpdates, fetchReportSummary, refreshProfileGuidance } from './unified-profile.api';
import type { RefreshArea } from './unified-profile.types';

export function useProfile() {
  return useQuery({ queryKey: queryKeys.unifiedProfile.profile(), queryFn: fetchProfile, staleTime: 60_000 });
}

// Re-runs the plan from the newest summary, then shows the new guidance straight away.
export function useRefreshProfileGuidance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (areas?: RefreshArea[]) => refreshProfileGuidance(areas),
    // Reload the profile, so the guidance and the latest summary are read together from the server.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.unifiedProfile.profile() });
    },
  });
}

export function useProfileUpdates(limit = 20) {
  return useQuery({ queryKey: [...queryKeys.unifiedProfile.updates(), limit], queryFn: () => fetchProfileUpdates(limit), staleTime: 60_000 });
}

// Off until a report id is given.
export function useReportSummary(reportId: string | null) {
  return useQuery({
    queryKey: queryKeys.unifiedProfile.summary(reportId ?? ''),
    queryFn: () => fetchReportSummary(reportId ?? ''),
    enabled: !!reportId,
    staleTime: 5 * 60_000,
  });
}
