// The seven days (Monday to Sunday, India time) that hold the given India day, as YYYY-MM-DD.
export function weekKeysOf(dayKey: string): string[] {
  const [y, m, d] = dayKey.split('-').map(Number);
  const start = Date.UTC(y, m - 1, d);
  const mondayOffset = (new Date(start).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => new Date(start - mondayOffset * 86400000 + i * 86400000).toISOString().slice(0, 10));
}

export const WEEK_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
