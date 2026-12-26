// Today's date in India, as YYYY-MM-DD: the day a chart belongs to on the server.
export function todayIndiaKey(): string {
  return new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

// A chart day as the person reads it, e.g. "Fri, 18 Dec". The day is India time (YYYY-MM-DD). An older server may not send the day.
export function formatChartDay(value: string | null | undefined): string {
  if (!value) return 'Earlier chart';
  const date = value.length === 10 ? new Date(`${value}T00:00:00+05:30`) : new Date(value);
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

// The India day (YYYY-MM-DD) a chart was made on, from its timestamp.
export function dayOfTimestamp(iso: string): string {
  return new Date(new Date(iso).getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

// The seven days of the week (Monday to Sunday, India time) that holds the given day, as YYYY-MM-DD.
export function weekKeysOf(dayKey: string): string[] {
  const [y, m, d] = dayKey.split('-').map(Number);
  const start = Date.UTC(y, m - 1, d);
  const mondayOffset = (new Date(start).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => new Date(start - mondayOffset * 86400000 + i * 86400000).toISOString().slice(0, 10));
}

// The day (YYYY-MM-DD) that is the given number of days after another.
export function addDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// The hour now in India, 0 to 23.
export function indiaHourNow(): number {
  return new Date(Date.now() + 330 * 60 * 1000).getUTCHours();
}
