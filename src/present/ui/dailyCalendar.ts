/** Local dates use the same unpadded yyyy-m-d keys as the save file. */
export function daysInMonth(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

export function dailyProgress(count: number, days: number): number {
  return Math.min(1, Math.max(0, count / Math.min(30, days)));
}

export function daysThisMonth(days: number[], lastDate: string, today: string): number[] {
  const month = today.slice(0, today.lastIndexOf('-') + 1);
  // Undated tutorial saves already contain demo stamps.
  return !lastDate || lastDate.startsWith(month) ? days : [];
}

export function recordDailyStamp(days: number[], lastDate: string, today: string): number[] {
  const current = daysThisMonth(days, lastDate, today);
  const day = Number(today.slice(today.lastIndexOf('-') + 1));
  return current.includes(day) ? current : [...current, day];
}

/** One grant at each milestone. February's final milestone is its last day. */
export function dailyMilestones(days: number) {
  return [7, 15, Math.min(30, days)];
}

export function dailyToolSets(before: number, after: number, days: number): number {
  return dailyMilestones(days).reduce((count, target, index) =>
    count + (before < target && after >= target ? index + 1 : 0), 0);
}

// Legacy builds seeded days 1–9 even on a fresh profile. The last dated win is
// evidence of a real check-in even if that day was already in the sample list.
export function readDailyStamps(raw: unknown, lastDate: string, legacy: boolean): number[] {
  if (!lastDate || !Array.isArray(raw)) return [];
  const days = [...new Set<number>(raw.filter(n => Number.isInteger(n) && n >= 1 && n <= 31))];
  if (!legacy || days.length < 9 || !days.slice(0, 9).every((n, i) => n === i + 1)) return days;
  const lastDay = Number(lastDate.split('-')[2]);
  return days.filter(n => n > 9 || n === lastDay);
}
