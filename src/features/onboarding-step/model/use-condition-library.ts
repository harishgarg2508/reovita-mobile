import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { api } from '@shared/api';

export interface ConditionLibraryItem {
  code: string;
  tier: number;
  condition_name: string;
  family_prompt: string;
  // Only approved entries reach the app. Pending entries are never returned by the server.
  review_status: string;
  // Plain-language summary and the trusted page it came from. Null when none is written yet.
  description: string | null;
  description_source: string | null;
}

interface ConditionLibraryPage {
  items: ConditionLibraryItem[];
  next_offset: number | null;
}

// The condition library from the server, one page at a time. The pages are flattened into one list; call fetchNextPage when
// the person scrolls near the end. Cached for a minute, so reopening the list is instant.
export function useConditionLibrary(query: string) {
  const term = query.trim();
  const infinite = useInfiniteQuery({
    queryKey: ['onboarding', 'condition-library', term.toLowerCase()],
    queryFn: async ({ pageParam }): Promise<ConditionLibraryPage> => {
      const { data } = await api.get<ConditionLibraryPage>('/v1/onboarding/conditions/library', {
        params: { q: term, offset: pageParam, limit: 20 },
      });
      return data;
    },
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_offset ?? undefined,
    staleTime: 60_000,
    retry: false,
  });
  const data = infinite.data ? infinite.data.pages.flatMap((page) => page.items) : undefined;
  return {
    data,
    isError: infinite.isError,
    isFetching: infinite.isFetching,
    hasNextPage: infinite.hasNextPage,
    isFetchingNextPage: infinite.isFetchingNextPage,
    fetchNextPage: infinite.fetchNextPage,
  };
}

export interface ConditionLibraryGroup {
  category: string;
  label: string;
  items: ConditionLibraryItem[];
}

// The approved library grouped by body area, in display order. Used by the picker when nothing is typed.
export function useConditionLibraryGroups() {
  return useQuery({
    queryKey: ['onboarding', 'condition-library-groups'],
    queryFn: async (): Promise<ConditionLibraryGroup[]> => {
      const { data } = await api.get<{ groups: ConditionLibraryGroup[] }>('/v1/onboarding/conditions/library/groups');
      return data.groups;
    },
    staleTime: 60_000,
    retry: false,
  });
}

// The name a picked entry is saved under. Commas are removed because the saved Other text is a comma-separated list.
export function libraryPickName(item: Pick<ConditionLibraryItem, 'condition_name'>): string {
  return item.condition_name.replace(/,\s*/g, ' ');
}
