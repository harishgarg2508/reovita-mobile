import { useQuery } from '@tanstack/react-query';

import { api } from '@shared/api';

export interface ConditionSearchResult {
  label: string;
  tag: string;
}

const MIN_QUERY_LENGTH = 2;

// Server-side search of the condition chips. Runs only for a query of two letters or more. Results are kept for a minute,
// so a word typed again is shown at once. The screen falls back to its local matches when this request fails.
export function useConditionSearch(query: string) {
  const term = query.trim();
  return useQuery({
    queryKey: ['onboarding', 'condition-search', term.toLowerCase()],
    queryFn: async (): Promise<ConditionSearchResult[]> => {
      const { data } = await api.get<{ items: ConditionSearchResult[] }>('/v1/onboarding/conditions/search', { params: { q: term } });
      return data.items;
    },
    enabled: term.length >= MIN_QUERY_LENGTH,
    staleTime: 60_000,
    retry: false,
  });
}
