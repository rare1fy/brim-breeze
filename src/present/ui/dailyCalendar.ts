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
