// Budget-warning job — morning cron. For every enabled+linked user,
// each budget of the CURRENT Bangkok month whose confirmed spending
// reached the warning level (getBudgetStatus: 80%, the same threshold
// the web uses) gets a push: category, budget, spent, remaining, and
// the near/over status. One push per level per category per month:
// period_key "<month>:<category>" for the warning and
// "<month>:<category>:over" once spending exceeds the budget.
//
// Spending per category comes from the dashboard snapshot
// (categoryExpense — confirmed expenses only); budget rows come from
// the budgets data layer. No math is re-implemented here.

import { loadFinanceSnapshot } from "@/lib/data/dashboard-core";
import { getBudgetsForUser } from "@/lib/data/budgets";
import { budgetWarningMessage } from "@/lib/line/messages";
import { getBudgetStatus } from "@/lib/finance-calc";
import { todayInBangkok } from "@/lib/dates";

import {
  runForEligibleUsers,
  sendNotification,
  type JobRunResult,
  type NotificationJobDeps,
} from "./shared";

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
      const status = getBudgetStatus((spent / budget.amount) * 100);
      if (status === "ok") continue;

      await sendNotification(
        deps,
        {
          userId: account.userId,
          lineUserId: account.lineUserId,
          type: "budget_warning",
          // One alert per level per month: the 80% warning keeps its
          // original key, going over budget later earns a second one.
          periodKey:
            status === "over"
              ? `${monthKey}:${budget.category}:over`
              : `${monthKey}:${budget.category}`,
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
