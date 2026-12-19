// Calendar arithmetic on the device's own dates. Weeks start on Monday.

export function toDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// The first and last day of a month. month is 0 to 11.
export function monthRange(year: number, month: number): { from: string; to: string } {
  return { from: toDay(new Date(year, month, 1)), to: toDay(new Date(year, month + 1, 0)) };
}

// The month as weeks of seven cells. A cell outside the month is null.
export function monthWeeks(year: number, month: number): (string | null)[][] {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= days; day++) cells.push(toDay(new Date(year, month, day)));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
