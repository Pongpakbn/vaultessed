import { computeBudgetSummaries } from "@/lib/data/budgets";
import { getDemoLedger } from "@/lib/demo-ledger";
import type { Budget } from "@/types/finance";

/** Every demo screen reads the same current ledger, using the real calculation. */
export function demoBudgetSummaries(monthStart: string, budgets: Budget[] = getDemoLedger().budgets) {
  const ledger = getDemoLedger();
  return computeBudgetSummaries(budgets.filter(row => row.monthStart === monthStart), ledger.expenses, monthStart, ledger.incomes);
}
