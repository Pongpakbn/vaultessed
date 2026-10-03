// Budget-warning job — morning cron. For every enabled+linked user,
// each budget of the CURRENT Bangkok month whose confirmed spending
// reached BUDGET_WARNING_THRESHOLD_PERCENT (80%) or exceeded it gets
// one push: category, budget, spent, remaining, and the near/over
// status. period_key = "<month>:<category>" — one warning per
// category per month, ever.
//
// Spending per category comes from the dashboard snapshot
// (categoryExpense — confirmed expenses only); budget rows come from
// the budgets data layer. No math is re-implemented here.

import { loadFinanceSnapshot } from "@/lib/data/dashboard-core";
import { getBudgetsForUser } from "@/lib/data/budgets";
import { budgetWarningMessage } from "@/lib/line/messages";
import { todayInBangkok } from "@/lib/dates";

import {
  runForEligibleUsers,
  sendNotification,
  type JobRunResult,
  type NotificationJobDeps,
} from "./shared";

/** Warn from this much of the budget used (inclusive). */
export const BUDGET_WARNING_THRESHOLD_PERCENT = 80;

export async function runBudgetWarning(
  deps: NotificationJobDeps
): Promise<JobRunResult> {
  return runForEligibleUsers(deps, "budget_warning", async (account, result) => {
    const now = deps.now();
    const today = todayInBangkok(now);
    const monthKey = today.slice(0, 7);

    const [snapshot, budgets] = await Promise.all([
      loadFinanceSnapshot(deps.supabase, account.userId, `${monthKey}-01`, now),
      getBudgetsForUser(deps.supabase, account.userId, `${monthKey}-01`),
    ]);

    for (const budget of budgets) {
      if (budget.amount <= 0) continue; // validation normally prevents this
      const spent =
        snapshot.categoryExpense.find(
          (entry) => entry.category === budget.category
        )?.total ?? 0;
      const percentUsed = (spent / budget.amount) * 100;
      if (percentUsed < BUDGET_WARNING_THRESHOLD_PERCENT) continue;

      await sendNotification(
        deps,
        {
          userId: account.userId,
          lineUserId: account.lineUserId,
          type: "budget_warning",
          periodKey: `${monthKey}:${budget.category}`,
          message: budgetWarningMessage({
            category: budget.category,
            budgetAmount: budget.amount,
            spentAmount: spent,
            remainingAmount: budget.amount - spent,
            over: spent > budget.amount,
            appUrl: deps.appUrl,
          }),
        },
        result
      );
    }
  });
}
