// Formatting helpers for currency, dates (Thai Buddhist calendar), categories,
// and expense status. Pure functions only — safe on both server and client.

import type { ExpenseSource, ExpenseStatus, RecurringBill } from "@/types/finance";

const THAI_MONTHS_SHORT = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
] as const;

const BUDDHIST_YEAR_OFFSET = 543;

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

export type AmountSign = "+" | "−" | "";

/**
 * Screen-reader text for a signed amount, e.g. ("−", 120) -> "ลบ 120 บาท".
 * Readers skip or mispronounce "−฿", so the visible text is hidden
 * from them and this is read instead.
 */
export function spokenAmount(sign: AmountSign, amount: number): string {
  const minus = sign === "−" || (sign === "" && amount < 0);
  const prefix = minus ? "ลบ " : sign === "+" ? "บวก " : "";
  const digits = Math.abs(amount).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
  return `${prefix}${digits} บาท`;
}

/**
 * Formats a date in Thai, e.g. "2026-09-15" -> "15 ก.ย. 2569".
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

  const monthName = THAI_MONTHS_SHORT[month - 1] ?? "";
  return `${day} ${monthName} ${year + BUDDHIST_YEAR_OFFSET}`;
}

/** Month label from a "YYYY-MM" key, e.g. "2026-09" -> "ก.ย. 2569"
 *  (Buddhist year, matching formatDate — the selector spans ±months
 *  across year boundaries, so the year must be visible). */
export function formatMonthLabel(monthKey: string): string {
  const month = Number(monthKey.slice(5, 7));
  const year = Number(monthKey.slice(0, 4));
  const monthName = THAI_MONTHS_SHORT[month - 1];
  if (!monthName || !year) return monthKey;
  return `${monthName} ${year + BUDDHIST_YEAR_OFFSET}`;
}

/** Short day-month label, e.g. "2026-09-15" -> "15 ก.ย.". */
export function formatDayMonth(date: string): string {
  const [y, m, d] = date.split("-");
  if (!y || !m || !d) return date;
  return `${Number(d)} ${THAI_MONTHS_SHORT[Number(m) - 1] ?? ""}`;
}

/** Returns the category label, with a fallback for empty values. */
export function formatCategory(category: string): string {
  return category.trim() || "ไม่ระบุ";
}

/** Thai label for an expense status. */
export function getStatusLabel(status: ExpenseStatus): string {
  switch (status) {
    case "pending":
      return "รอตรวจสอบ";
    case "confirmed":
      return "ยืนยันแล้ว";
    case "cancelled":
      return "ยกเลิก";
  }
}

const SOURCE_LABELS: Record<ExpenseSource, string> = {
  web: "เว็บ",
  discord_text: "Discord (ข้อความ)",
  discord_receipt: "Discord (สลิป)",
  line_text: "LINE (ข้อความ)",
  line_receipt: "LINE (สลิป)",
  import_csv: "นำเข้า CSV",
  import_scb: "SCB Statement",
};

/** Thai label for where an expense was recorded from. */
export function formatSource(source: ExpenseSource): string {
  return SOURCE_LABELS[source];
}

/** Thai label for a recording channel stored as free text: incomes.source
 *  has no CHECK constraint, so an unknown value shows as stored. */
export function formatSourceLabel(source: string): string {
  return Object.hasOwn(SOURCE_LABELS, source) ? SOURCE_LABELS[source as ExpenseSource] : source;
}

/** Weekday names for bill schedules: index 0 = 1 (Monday) … 6 = 7 (Sunday). */
export const THAI_WEEKDAYS = [
  "จันทร์",
  "อังคาร",
  "พุธ",
  "พฤหัสบดี",
  "ศุกร์",
  "เสาร์",
  "อาทิตย์",
] as const;

export const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
] as const;

/** How far off a bill occurrence is; negative days = overdue. */
export function formatDueIn(daysUntil: number): string {
  if (daysUntil < 0) return `เลยกำหนด ${-daysUntil} วัน`;
  if (daysUntil === 0) return "ครบกำหนดวันนี้";
  if (daysUntil === 1) return "พรุ่งนี้";
  return `อีก ${daysUntil} วัน`;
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
 *  "+12% เทียบกับเดือนที่แล้ว"; null means the month before had no total. */
export function formatMonthChange(changeRatio: number | null): string {
  const direction = monthChangeDirection(changeRatio);
  if (direction === null || changeRatio === null) return "เดือนที่แล้วไม่มียอดให้เทียบ";
  if (direction === "flat") return "เท่ากับเดือนที่แล้ว";
  const percent = Math.round(Math.abs(changeRatio) * 100).toLocaleString("en-US");
  return `${direction === "up" ? "+" : "−"}${percent}% เทียบกับเดือนที่แล้ว`;
}

/** "วันที่ 5 ของทุกเดือน" / "ทุกวันจันทร์" / "ทุกปี วันที่ 1 มกราคม". */
export function formatBillSchedule(
  bill: Pick<RecurringBill, "frequency" | "dueDay" | "dueMonth">
): string {
  switch (bill.frequency) {
    case "weekly":
      return `ทุกวัน${THAI_WEEKDAYS[bill.dueDay - 1] ?? ""}`;
    case "yearly":
      return `ทุกปี วันที่ ${bill.dueDay} ${THAI_MONTHS[(bill.dueMonth ?? 1) - 1] ?? ""}`;
    case "monthly":
      return `วันที่ ${bill.dueDay} ของทุกเดือน`;
  }
}
