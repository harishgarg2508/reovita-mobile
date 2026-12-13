// What happened on one day. Titles only: the detail screen behind route holds the content.
export type CalendarKind = 'report' | 'measurement' | 'meal_scan' | 'fridge_scan' | 'workout' | 'plan';

export interface CalendarItem {
  date: string; // yyyy-mm-dd, India date
  kind: CalendarKind;
  title: string;
  ref_id: string | null;
  route: string;
}

export interface CalendarRange {
  from: string;
  to: string;
  items: CalendarItem[];
}
