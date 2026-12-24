const DAY_MS = 86_400_000;

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** With this many days left or fewer there is no amount per day: nearly the whole balance would read as one day's budget. */
const NO_PACE_DAYS = 3;

/** Days until the end of the window, counting today and the last day. Null without a window or when it has ended. */
function daysLeftInWindow(windowEnd: string | undefined, today: string): number | null {
  if (!windowEnd) return null;
  const daysLeft = dayNumber(windowEnd) - dayNumber(today) + 1;
  return daysLeft >= 1 ? daysLeft : null; // an unreadable date gives NaN, which is not >= 1
}

/** The last days of the window, when bills due after it matter more than an amount per day. */
export function isNearWindowEnd(windowEnd: string | undefined, today: string): boolean {
  const daysLeft = daysLeftInWindow(windowEnd, today);
  return daysLeft !== null && daysLeft <= NO_PACE_DAYS;
}

/**
 * How much can be spent per day until the end of the window: safeToSpend divided by the days left,
 * counting today. Null when there is nothing to pace (no money left, no window, or the window already ended)
 * and in the last days of the window.
 */
export function dailyPace(safeToSpend: number, windowEnd: string | undefined, today: string): number | null {
  const daysLeft = daysLeftInWindow(windowEnd, today);
  if (daysLeft === null || daysLeft <= NO_PACE_DAYS || !(safeToSpend > 0)) return null;
  return Math.floor((safeToSpend / daysLeft) * 100) / 100;
}
