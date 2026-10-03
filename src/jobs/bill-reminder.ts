// Bill-reminder job — morning cron. For every enabled+linked user,
// each ACTIVE recurring bill due within BILL_LEAD_DAYS (today
// included) gets its own push: name, amount, due date, days left.
// period_key = "<billId>:<nextDueDate>" — one reminder per bill per
// due cycle, so a bill is never nagged twice for the same date.
//
// Due-date math is finance-calc's upcomingBills (the dashboard's
// own helper) run over the full bill list, not the snapshot's
// top-4 slice.

import { loadFinanceSnapshot } from "@/lib/data/dashboard-core";
import { upcomingBills } from "@/lib/finance-calc";
import { billReminderMessage } from "@/lib/line/messages";
import { todayInBangkok } from "@/lib/dates";

import {
  runForEligibleUsers,
  sendNotification,
  type JobRunResult,
  type NotificationJobDeps,
} from "./shared";

/** Notify when a bill is due within this many days (inclusive). */
export const BILL_LEAD_DAYS = 3;

export async function runBillReminder(
  deps: NotificationJobDeps
): Promise<JobRunResult> {
  return runForEligibleUsers(deps, "bill_reminder", async (account, result) => {
    const now = deps.now();
    const today = todayInBangkok(now);

    const snapshot = await loadFinanceSnapshot(
      deps.supabase,
      account.userId,
      `${today.slice(0, 7)}-01`,
      now
    );

    // No slice — every active bill must be checked, not just the
    // nearest four the dashboard shows.
    const due = upcomingBills(snapshot.bills, now, snapshot.bills.length)
      .filter((bill) => bill.daysUntil >= 0 && bill.daysUntil <= BILL_LEAD_DAYS);

    for (const bill of due) {
      await sendNotification(
        deps,
        {
          userId: account.userId,
          lineUserId: account.lineUserId,
          type: "bill_reminder",
          periodKey: `${bill.id}:${bill.nextDueDate}`,
          message: billReminderMessage(bill, deps.appUrl),
        },
        result
      );
    }
  });
}
