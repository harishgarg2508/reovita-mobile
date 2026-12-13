import { api } from '@shared/api';

import type { CalendarRange } from './calendar.types';

// GET /v1/calendar. from and to are yyyy-mm-dd; the range is at most 62 days.
export async function fetchCalendar(from: string, to: string): Promise<CalendarRange> {
  const { data } = await api.get<CalendarRange>('/v1/calendar', { params: { from, to } });
  return data;
}
