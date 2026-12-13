import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@shared/api/query-keys';

import { fetchCalendar } from './calendar.api';
import { ALL_CALENDAR_FILTERS, type CalendarFilters } from './calendar.types';

// The items of one range of days. Each month the person opens is one range.
export function useCalendar(from: string, to: string, filters: CalendarFilters = ALL_CALENDAR_FILTERS) {
  return useQuery({
    queryKey: queryKeys.calendar.range(from, to, filters),
    queryFn: () => fetchCalendar(from, to, filters),
    staleTime: 60_000,
  });
}
