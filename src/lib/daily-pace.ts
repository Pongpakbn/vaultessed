const DAY_MS = 86_400_000;

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/**
 * How much can be spent per day until the end of the window: safeToSpend divided by the days left,
 * counting today. Null when there is nothing to pace (no money left, no window, or the window already ended).
 */
export function dailyPace(safeToSpend: number, windowEnd: string | undefined, today: string): number | null {
  if (!windowEnd || !(safeToSpend > 0)) return null;
  const end = dayNumber(windowEnd);
  const start = dayNumber(today);
  if (Number.isNaN(end) || Number.isNaN(start) || end < start) return null;
  const daysLeft = end - start + 1;
  return Math.floor((safeToSpend / daysLeft) * 100) / 100;
}
