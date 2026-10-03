// Pending-receipt-reminder job — morning cron. One push per
// enabled+linked user per Bangkok day when any OCR pending expense
// has waited at least PENDING_MIN_AGE_HOURS. period_key = the date —
// at most one reminder a day, however many receipts wait.
//
// Pending list comes from the dashboard snapshot (same status rules
// as everywhere: pending only, newest first).

import { loadFinanceSnapshot } from "@/lib/data/dashboard-core";
import { pendingReminderMessage } from "@/lib/line/messages";
import { todayInBangkok } from "@/lib/dates";

import {
  runForEligibleUsers,
  sendNotification,
  type JobRunResult,
  type NotificationJobDeps,
} from "./shared";

/** Remind when a pending receipt has waited at least this long. */
export const PENDING_MIN_AGE_HOURS = 24;

function hasWaitedLongEnough(createdAt: string, now: Date): boolean {
  return now.getTime() - Date.parse(createdAt) >= PENDING_MIN_AGE_HOURS * 3_600_000;
}

export async function runPendingReceiptReminder(
  deps: NotificationJobDeps
): Promise<JobRunResult> {
  return runForEligibleUsers(
    deps,
    "pending_receipt_reminder",
    async (account, result) => {
      const now = deps.now();
      const today = todayInBangkok(now);

      const snapshot = await loadFinanceSnapshot(
        deps.supabase,
        account.userId,
        `${today.slice(0, 7)}-01`,
        now
      );
      const stale = snapshot.pendingExpenses.filter((expense) =>
        hasWaitedLongEnough(expense.createdAt, now)
      );
      if (stale.length === 0) return;

      await sendNotification(
        deps,
        {
          userId: account.userId,
          lineUserId: account.lineUserId,
          type: "pending_receipt_reminder",
          periodKey: today,
          message: pendingReminderMessage(stale.length, deps.appUrl),
        },
        result
      );
    }
  );
}
