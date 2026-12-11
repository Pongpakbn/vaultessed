import { todayInBangkok } from "@/lib/dates";
import { formatDate } from "@/lib/format";

export type DateGroup<T> = {
  /** YYYY-MM-DD */
  date: string;
  /** "วันนี้", "เมื่อวาน" or the formatted date. */
  label: string;
  rows: T[];
  /** Sum of the rows that count (see `counts`), in baht rounded to the satang. */
  subtotal: number;
};

const dayBefore = (isoDate: string) => new Date(Date.parse(`${isoDate}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Header text for a day: relative for today and yesterday, otherwise the Thai date. */
export function dateGroupLabel(date: string, today: string = todayInBangkok()): string {
  if (date === today) return "วันนี้";
  if (date === dayBefore(today)) return "เมื่อวาน";
  return formatDate(date);
}

/**
 * Splits rows into runs of the same day, keeping the given order (lists arrive newest first).
 * The subtotal only adds rows for which `counts` is true, e.g. confirmed rows that are not internal transfers.
 */
export function groupByDate<T>(
  rows: T[],
  getDate: (row: T) => string,
  getAmount: (row: T) => number,
  counts: (row: T) => boolean = () => true,
  today: string = todayInBangkok(),
): DateGroup<T>[] {
  const groups: (DateGroup<T> & { cents: number })[] = [];
  for (const row of rows) {
    const date = getDate(row).slice(0, 10);
    let group = groups[groups.length - 1];
    if (!group || group.date !== date) {
      group = { date, label: dateGroupLabel(date, today), rows: [], subtotal: 0, cents: 0 };
      groups.push(group);
    }
    group.rows.push(row);
    if (counts(row)) group.cents += Math.round(getAmount(row) * 100);
  }
  return groups.map(({ cents, ...group }) => ({ ...group, subtotal: cents / 100 }));
}
