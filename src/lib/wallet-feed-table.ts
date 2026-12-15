import { formatDate } from "@/lib/format";
import type { AccountFeedEntry } from "@/lib/wallet";

/** The card's transactions table: the columns that sort. */
export type FeedColumn = "date" | "label" | "type" | "amount";
export type FeedSort = { column: FeedColumn; direction: "asc" | "desc" };
/** Dropdown filters above the table; "" means all. */
export type FeedFilters = { type: FeedTypeFilter; month: string };
export type FeedTypeFilter = "" | "รายจ่าย" | "รายรับ" | "เงินโอน";

export const feedType = (entry: AccountFeedEntry): Exclude<FeedTypeFilter, ""> => entry.transfer ? "เงินโอน" : entry.direction === "in" ? "รายรับ" : "รายจ่าย";
/** Income counts positive, everything out negative, so sorting by amount reads as "money in to money out". */
export const signedAmount = (entry: AccountFeedEntry): number => entry.direction === "in" ? entry.amount : -entry.amount;

export const FEED_TYPE_OPTIONS = ["รายจ่าย", "รายรับ", "เงินโอน"] as const;

export type MonthOption = { value: string; label: string };

/** Months that have rows, newest first, built from the data (a hardcoded range would list empty months). */
export function monthOptions(rows: AccountFeedEntry[]): MonthOption[] {
  const months = [...new Set(rows.map(row => row.date.slice(0, 7)))].sort().reverse();
  return months.map(value => ({ value, label: formatDate(`${value}-01`).replace(/^\d+\s*/, "") }));
}

/** Global search over the label, the type, the amount and the date the user sees. */
export function matchesSearch(entry: AccountFeedEntry, search: string): boolean {
  const query = search.trim().toLowerCase();
  if (!query) return true;
  return [entry.label, feedType(entry), entry.amount.toFixed(2), formatDate(entry.date)].some(text => text.toLowerCase().includes(query));
}

export function applyFeedView(rows: AccountFeedEntry[], search: string, filters: FeedFilters, sort: FeedSort): AccountFeedEntry[] {
  const kept = rows.filter(row => matchesSearch(row, search) && (!filters.type || feedType(row) === filters.type) && (!filters.month || row.date.startsWith(filters.month)));
  const compare = (a: AccountFeedEntry, b: AccountFeedEntry): number => {
    if (sort.column === "date") return Date.parse(a.date) - Date.parse(b.date);
    if (sort.column === "label") return a.label.localeCompare(b.label, "th");
    if (sort.column === "type") return feedType(a).localeCompare(feedType(b), "th");
    return signedAmount(a) - signedAmount(b);
  };
  // Array.sort is stable, so rows tied on the chosen column keep the feed's newest-first order.
  return [...kept].sort((a, b) => sort.direction === "asc" ? compare(a, b) : compare(b, a));
}
