// Bill-reminder job — morning cron. For every enabled+linked user,
// each ACTIVE recurring bill due within BILL_LEAD_DAYS (today
// included) gets its own push: name, amount, due date, days left.
// period_key = "<billId>:<nextDueDate>" — one reminder per bill per
// due cycle, so a bill is never nagged twice for the same date.
//
// Due-date math is finance-calc's upcomingBills (the dashboard's
// own helper) run over the full bill list, not the snapshot's
// top-4 slice.

import { addDaysISO, billDueDatesISO, daysBetweenISO } from "@/lib/finance-calc";
import { billReminderMessage } from "@/lib/line/messages";
import { todayInBangkok } from "@/lib/dates";

import {
  loadSnapshot,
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

    const snapshot = await loadSnapshot(deps, account.userId, `${today.slice(0, 7)}-01`);

    // Every unpaid occurrence in the next BILL_LEAD_DAYS, per active
    // bill — not the bill's oldest unpaid one, which may be overdue and
    // would hide the upcoming occurrence.
    const until = addDaysISO(today, BILL_LEAD_DAYS);
    const due = snapshot.bills
      .filter((bill) => bill.isActive)
      .flatMap((bill) =>
        billDueDatesISO(bill, today, until).map((nextDueDate) => ({
          ...bill,
          nextDueDate,
          daysUntil: daysBetweenISO(today, nextDueDate),
        }))
      );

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
