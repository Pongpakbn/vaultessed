// Daily-summary job — 20:00 Asia/Bangkok via the evening cron. One
// push per enabled+linked user per Bangkok day (period_key = the
// date): today's confirmed spend + count, the month so far, the
// pending count and a dashboard link. Zero-activity days still send —
// the user asked for a daily recap, and the numbers stay true.
//
// All money math comes from dashboard-core/finance-calc (the
// dashboard's own implementation) — this file only orchestrates.

import { loadFinanceSnapshot } from "@/lib/data/dashboard-core";
import { totalExpenses } from "@/lib/finance-calc";
import { dailySummaryMessage } from "@/lib/line/messages";
import { hourInBangkok, todayInBangkok } from "@/lib/dates";

import {
  logEvent,
  runForEligibleUsers,
  sendNotification,
  type JobRunResult,
  type NotificationJobDeps,
} from "./shared";

/** The summary goes out at 20:00 Bangkok — earlier runs are a no-op
 *  unless force (manual testing). */
export const DAILY_SUMMARY_HOUR = 20;

export async function runDailySummary(
  deps: NotificationJobDeps
): Promise<JobRunResult> {
  if (!deps.force && hourInBangkok(deps.now()) < DAILY_SUMMARY_HOUR) {
    logEvent("job_not_due", { type: "daily_summary" });
    return { sent: 0, skippedDuplicate: 0, failed: 0, usersConsidered: 0 };
  }

  return runForEligibleUsers(
    deps,
    "daily_summary",
    async (account, result) => {
      const now = deps.now();
      const today = todayInBangkok(now);

      const snapshot = await loadFinanceSnapshot(
        deps.supabase,
        account.userId,
        `${today.slice(0, 7)}-01`,
        now
      );
      const todayExpenses = snapshot.expenses.filter(
        (expense) =>
          expense.status === "confirmed" && expense.expenseDate === today
      );

      await sendNotification(
        deps,
        {
          userId: account.userId,
          lineUserId: account.lineUserId,
          type: "daily_summary",
          periodKey: today,
          message: dailySummaryMessage({
            dateISO: today,
            todayTotal: totalExpenses(todayExpenses),
            todayCount: todayExpenses.length,
            monthTotal: snapshot.monthlyExpense,
            pendingCount: snapshot.pendingExpenses.length,
            appUrl: deps.appUrl,
          }),
        },
        result
      );
    }
  );
}
