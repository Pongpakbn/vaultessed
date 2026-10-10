// Every status the app shows maps to one of five tones. Components
// render a tone through StatusBadge (or a tone-keyed mark class), never
// through their own color strings, so one status always looks the same.

import type { BudgetStatus } from "@/lib/finance-calc";
import type { ExpenseStatus, SafeToSpendResult } from "@/types/finance";

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

export const EXPENSE_STATUS_TONE: Record<ExpenseStatus, StatusTone> = {
  pending: "warning",
  confirmed: "success",
  cancelled: "neutral",
};

export const BUDGET_STATUS_TONE: Record<BudgetStatus, StatusTone> = {
  ok: "success",
  warning: "warning",
  over: "danger",
};

export const SAFE_TO_SPEND_TONE: Record<SafeToSpendResult["status"], StatusTone> = {
  safe: "success",
  caution: "warning",
  at_risk: "danger",
};

/** Days a bill can be away and still read as "due soon". */
export const BILL_DUE_SOON_DAYS = 3;

/** Overdue is danger, due within BILL_DUE_SOON_DAYS is warning, later
 *  is neutral. Negative days = overdue. */
export function billDueTone(daysUntil: number): StatusTone {
  if (daysUntil < 0) return "danger";
  if (daysUntil <= BILL_DUE_SOON_DAYS) return "warning";
  return "neutral";
}
