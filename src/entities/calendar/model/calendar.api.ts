import { api } from '@shared/api';

import { ALL_CALENDAR_FILTERS, type CalendarFilters, type CalendarRange } from './calendar.types';

// GET /v1/calendar. from and to are yyyy-mm-dd; the range is at most 62 days. Each kind is sent as a filter (true or false).
export async function fetchCalendar(from: string, to: string, filters: CalendarFilters = ALL_CALENDAR_FILTERS): Promise<CalendarRange> {
  const { data } = await api.get<CalendarRange>('/v1/calendar', {
    params: {
      from,
      to,
      report: String(filters.report),
      measurement: String(filters.measurement),
      meal: String(filters.meal),
      fridge: String(filters.fridge),
      workout: String(filters.workout),
      timetable: String(filters.timetable),
    },
  });
  return data;
}
