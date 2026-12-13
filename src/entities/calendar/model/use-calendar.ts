import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@shared/api/query-keys';

import { fetchCalendar } from './calendar.api';

// The items of one range of days. Each month the person opens is one range.
export function useCalendar(from: string, to: string) {
  return useQuery({
    queryKey: queryKeys.calendar.range(from, to),
    queryFn: () => fetchCalendar(from, to),
    staleTime: 60_000,
  });
}
