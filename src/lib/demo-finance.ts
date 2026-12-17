import { computeBudgetSummaries } from "@/lib/data/budgets";
import { getDemoLedger } from "@/lib/demo-ledger";
import type { Budget } from "@/types/finance";

/** The payday of the sample data (also the sample Settings), so every sample screen counts the same cycle. */
export const DEMO_INCOME_DAY = 25;

/** Every demo screen reads the same current ledger, using the real calculation. */
export function demoBudgetSummaries(monthStart: string, budgets: Budget[] = getDemoLedger().budgets) {
  const ledger = getDemoLedger();
  return computeBudgetSummaries(budgets.filter(row => row.monthStart === monthStart), ledger.expenses, monthStart, ledger.incomes, DEMO_INCOME_DAY);
}
