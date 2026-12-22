// Formatting helpers for currency, dates, categories,
// and expense status. Pure functions only — safe on both server and client.

import type { ExpenseSource, ExpenseStatus, RecurringBill } from "@/types/finance";
import { plural } from "@/lib/plural";
import { storedLabel } from "@/lib/stored-labels";

export const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Formats an amount as Thai Baht, e.g. 1250 -> "฿1,250.00". A negative amount
 * puts the minus before the symbol ("−฿31.17", the same form SignedAmount uses),
 * and an amount that rounds to zero is never shown as negative.
 */
export function formatCurrency(amount: number): string {
  const digits = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const negative = amount < 0 && Number(digits.replace(/,/g, "")) !== 0;
  return `${negative ? "−" : ""}฿${digits}`;
}

/**
 * Formats a date, e.g. "2026-09-15" -> "15 Sep 2026".
 * Date-only strings are parsed manually so the result never shifts
 * with the viewer's timezone.
 */
export function formatDate(date: string | Date): string {
  let year: number;
  let month: number;
  let day: number;

  if (typeof date === "string") {
    const [y, m, d] = date.split("-");
    year = Number(y);
    month = Number(m);
    day = Number(d);
  } else {
    year = date.getFullYear();
    month = date.getMonth() + 1;
    day = date.getDate();
  }

  if (!year || !month || !day) {
    return typeof date === "string" ? date : date.toDateString();
  }

  const monthName = SHORT_MONTHS[month - 1] ?? "";
  return `${day} ${monthName} ${year}`;
}

/** Month label from a "YYYY-MM" key, e.g. "2026-09" -> "Sep 2026"
 *  (the selector spans ±months across year boundaries, so the year
 *  must be visible). */
export function formatMonthLabel(monthKey: string): string {
  const month = Number(monthKey.slice(5, 7));
  const year = Number(monthKey.slice(0, 4));
  const monthName = SHORT_MONTHS[month - 1];
  if (!monthName || !year) return monthKey;
  return `${monthName} ${year}`;
}

/** Short day-month label, e.g. "2026-09-15" -> "15 Sep". */
export function formatDayMonth(date: string): string {
  const [y, m, d] = date.split("-");
  if (!y || !m || !d) return date;
  return `${Number(d)} ${SHORT_MONTHS[Number(m) - 1] ?? ""}`;
}

/** English label of a stored category (or income type), with a fallback for empty values. */
export function formatCategory(category: string): string {
  return storedLabel(category.trim()) || "Not specified";
}

/** Label for an expense status. */
export function getStatusLabel(status: ExpenseStatus): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "confirmed":
      return "Confirmed";
    case "cancelled":
      return "Cancelled";
  }
}

const SOURCE_LABELS: Record<ExpenseSource, string> = {
  web: "Web",
  discord_text: "Discord (message)",
  discord_receipt: "Discord (slip)",
  chat_text: "Chat (message)",
  chat_receipt: "Chat (slip)",
  import_csv: "CSV import",
  import_scb: "SCB Statement",
};

/** Label for where an expense was recorded from. */
export function formatSource(source: ExpenseSource): string {
  return SOURCE_LABELS[source];
}

/** Source text for a list row: nothing for "web" (typed in the app, which is almost every row), so the label only appears where it tells something. */
export function formatSourceIfNotWeb(source: string): string | null {
  return source === "web" ? null : formatSourceLabel(source);
}

/** Label for a recording channel stored as free text: incomes.source
 *  has no CHECK constraint, so an unknown value shows as stored. */
export function formatSourceLabel(source: string): string {
  return Object.hasOwn(SOURCE_LABELS, source) ? SOURCE_LABELS[source as ExpenseSource] : source;
}

/** Weekday names for bill schedules: index 0 = 1 (Monday) … 6 = 7 (Sunday). */
export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** How far off a bill occurrence is; negative days = overdue. */
export function formatDueIn(daysUntil: number): string {
  if (daysUntil < 0) return `${plural(-daysUntil, "day")} overdue`;
  if (daysUntil === 0) return "Due today";
  if (daysUntil === 1) return "Tomorrow";
  return `In ${daysUntil} days`;
}

export type MonthChangeDirection = "up" | "down" | "flat";

/** Which way a month total moved against the month before, after
 *  rounding to a whole percent; null when there was nothing to compare. */
export function monthChangeDirection(
  changeRatio: number | null
): MonthChangeDirection | null {
  if (changeRatio === null) return null;
  const percent = Math.round(Math.abs(changeRatio) * 100);
  if (percent === 0) return "flat";
  return changeRatio > 0 ? "up" : "down";
}

/** A month total's change against the month before, e.g. 0.124 ->
 *  "+12% vs last month"; null means the month before had no total. */
export function formatMonthChange(changeRatio: number | null): string {
  const direction = monthChangeDirection(changeRatio);
  if (direction === null || changeRatio === null) return "Nothing last month to compare with";
  if (direction === "flat") return "Same as last month";
  const percent = Math.round(Math.abs(changeRatio) * 100).toLocaleString("en-US");
  return `${direction === "up" ? "+" : "−"}${percent}% vs last month`;
}

/** "Day 5 of each month" / "Every Monday" / "Every year on 1 January". */
export function formatBillSchedule(
  bill: Pick<RecurringBill, "frequency" | "dueDay" | "dueMonth">
): string {
  switch (bill.frequency) {
    case "weekly":
      return `Every ${WEEKDAYS[bill.dueDay - 1] ?? ""}`;
    case "yearly":
      return `Every year on ${bill.dueDay} ${MONTHS[(bill.dueMonth ?? 1) - 1] ?? ""}`;
    case "monthly":
      return `Day ${bill.dueDay} of each month`;
  }
}
