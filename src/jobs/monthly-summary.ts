// Monthly-summary job — 09:00 Asia/Bangkok on the 1st of the month
// (morning cron). Summarizes the month that just ENDED: income,
// confirmed expenses, the recorded balance, the top category and the
// entry count, plus a dashboard link. period_key = the summarized
// month ("2026-09"), so a late retry can never double-send.
//
// A month with zero activity (no income, no confirmed expenses,
// nothing pending) is reserved then marked 'skipped' — nothing to
// recap is not a push.

import { loadFinanceSnapshot } from "@/lib/data/dashboard-core";
import { monthlySummaryMessage } from "@/lib/line/messages";
import { hourInBangkok, todayInBangkok } from "@/lib/dates";

import {
  logEvent,
  markNotificationSkipped,
  reserveNotificationSlot,
  runForEligibleUsers,
  sendReservedNotification,
  type JobRunResult,
  type NotificationJobDeps,
} from "./shared";

/** Sends from 09:00 Bangkok on the 1st, retrying through the 3rd —
 *  a single failed cron on the 1st must not drop the month's recap
 *  (period_key makes a late retry impossible to double-send). Other
 *  days are a no-op unless force (manual testing). */
export const MONTHLY_SUMMARY_DAY = 1;
export const MONTHLY_SUMMARY_RETRY_DAYS = 2;
export const MONTHLY_SUMMARY_HOUR = 9;

/** "2026-10-01" → "2026-09" (the month being summarized). */
export function previousMonthKey(todayISO: string): string {
  const year = Number(todayISO.slice(0, 4));
  const month = Number(todayISO.slice(5, 7));
  return month === 1
    ? `${year - 1}-12`
    : `${year}-${String(month - 1).padStart(2, "0")}`;
}

export async function runMonthlySummary(
  deps: NotificationJobDeps
): Promise<JobRunResult> {
  const today = todayInBangkok(deps.now());
  const day = Number(today.slice(8, 10));
  if (
    !deps.force &&
    (day < MONTHLY_SUMMARY_DAY ||
      day > MONTHLY_SUMMARY_DAY + MONTHLY_SUMMARY_RETRY_DAYS ||
      hourInBangkok(deps.now()) < MONTHLY_SUMMARY_HOUR)
  ) {
    logEvent("job_not_due", { type: "monthly_summary" });
    return { sent: 0, skippedDuplicate: 0, failed: 0, usersConsidered: 0 };
  }

  const monthKey = previousMonthKey(today);

  return runForEligibleUsers(
    deps,
    "monthly_summary",
    async (account, result) => {
      const now = deps.now();
      const snapshot = await loadFinanceSnapshot(
        deps.supabase,
        account.userId,
        `${monthKey}-01`,
        now
      );

      const logRowId = await reserveNotificationSlot(deps, {
        userId: account.userId,
        type: "monthly_summary",
        periodKey: monthKey,
      });
      if (!logRowId) {
        result.skippedDuplicate += 1;
        return;
      }

      const confirmedCount = snapshot.expenses.filter(
        (expense) =>
          expense.status === "confirmed" &&
          expense.expenseDate.slice(0, 7) === monthKey
      ).length;

      // Zero-activity month: record the consideration, send nothing.
      if (
        snapshot.monthlyIncome === 0 &&
        snapshot.monthlyExpense === 0 &&
        confirmedCount === 0 &&
        snapshot.pendingExpenses.length === 0
      ) {
        await markNotificationSkipped(deps, logRowId);
        logEvent("notification_skipped", { type: "monthly_summary" });
        return;
      }

      await sendReservedNotification(
        deps,
        {
          logRowId,
          lineUserId: account.lineUserId,
          type: "monthly_summary",
          message: monthlySummaryMessage({
            monthKey,
            income: snapshot.monthlyIncome,
            expense: snapshot.monthlyExpense,
            balance: snapshot.monthlyBalance,
            topCategory: snapshot.categoryExpense[0] ?? null,
            entryCount: confirmedCount,
            appUrl: deps.appUrl,
          }),
        },
        result
      );
    }
  );
}
