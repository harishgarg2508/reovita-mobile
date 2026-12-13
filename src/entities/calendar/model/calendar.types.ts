// What happened on one day. Titles only: the detail screen behind route holds the content.
export type CalendarKind = 'report' | 'measurement' | 'meal_scan' | 'fridge_scan' | 'workout' | 'plan';

export interface CalendarItem {
  date: string; // yyyy-mm-dd, India date
  kind: CalendarKind;
  title: string;
  ref_id: string | null;
  route: string;
}

// Which kinds the calendar asks for. Each flag is sent to the server as true or false.
export interface CalendarFilters {
  report: boolean;
  measurement: boolean;
  meal: boolean;
  fridge: boolean;
  workout: boolean;
  timetable: boolean;
}

export const ALL_CALENDAR_FILTERS: CalendarFilters = {
  report: true,
  measurement: true,
  meal: true,
  fridge: true,
  workout: true,
  timetable: true,
};

export interface CalendarRange {
  from: string;
  to: string;
  items: CalendarItem[];
}
