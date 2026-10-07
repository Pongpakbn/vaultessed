// The cron entrypoint's dispatcher — decides WHICH jobs a trigger
// runs from the current Asia/Bangkok time, so both schedule entries
// (morning 02:05 UTC / evening 13:05 UTC) and manual curls hit the
// same logic:
//
//   09:00–19:59 BKK  morning  → monthly (self-gated to the 1st),
//                              bill reminders, budget warnings,
//                              pending-receipt reminders
//   20:00–23:59 BKK  evening  → daily summary
//   00:00–08:59 BKK  idle     → nothing (no scheduled window)
//   force             all five (gates bypassed — manual testing)
//
// Every job is idempotent on its own (notification_logs), so a
// mis-timed double trigger can never double-send.

import { hourInBangkok } from "@/lib/dates";

import { runDailySummary } from "./daily-summary";
import { runMonthlySummary } from "./monthly-summary";
import { runBillReminder } from "./bill-reminder";
import { runBudgetWarning } from "./budget-warning";
import { runPendingReceiptReminder } from "./pending-receipt-reminder";
import type { JobRunResult, NotificationJobDeps } from "./shared";

/** Morning window opens at 09:00 Bangkok. */
export const MORNING_WINDOW_START_HOUR = 9;
/** Evening window (daily summary) opens at 20:00 Bangkok. */
export const EVENING_WINDOW_START_HOUR = 20;

export type ScheduledRunResult = {
  window: "morning" | "evening" | "idle" | "forced";
  /** Null = the window did not include this job. */
  monthlySummary: JobRunResult | null;
  billReminder: JobRunResult | null;
  budgetWarning: JobRunResult | null;
  pendingReceiptReminder: JobRunResult | null;
  dailySummary: JobRunResult | null;
};

export async function runScheduledNotifications(
  deps: NotificationJobDeps,
  options: { force?: boolean } = {}
): Promise<ScheduledRunResult> {
  const force = options.force ?? false;
  const hour = hourInBangkok(deps.now());
  const runDeps: NotificationJobDeps = {
    ...deps,
    ...(force ? { force: true } : {}),
    snapshots: new Map(),
  };

  const result: ScheduledRunResult = {
    window: force
      ? "forced"
      : hour >= EVENING_WINDOW_START_HOUR
        ? "evening"
        : hour >= MORNING_WINDOW_START_HOUR
          ? "morning"
          : "idle",
    monthlySummary: null,
    billReminder: null,
    budgetWarning: null,
    pendingReceiptReminder: null,
    dailySummary: null,
  };

  const runMorning =
    force ||
    (hour >= MORNING_WINDOW_START_HOUR && hour < EVENING_WINDOW_START_HOUR);
  const runEvening = force || hour >= EVENING_WINDOW_START_HOUR;

  if (runMorning) {
    result.monthlySummary = await runMonthlySummary(runDeps);
    result.billReminder = await runBillReminder(runDeps);
    result.budgetWarning = await runBudgetWarning(runDeps);
    result.pendingReceiptReminder = await runPendingReceiptReminder(runDeps);
  }

  if (runEvening) {
    result.dailySummary = await runDailySummary(runDeps);
  }

  return result;
}
