// Day-by-day balance of one account, for the wallet page's ActivityRibbon. Pure: no React, no I/O.

import { effectiveAccountBalance } from "@/lib/account-activity";
import { addDaysISO } from "@/lib/finance-calc";
import { formatDayMonth } from "@/lib/format";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";

export type BalancePoint = { date: string; label: string; value: number };

/** Most days a ribbon covers: a payday cycle never runs longer, so this only guards a bad `from`. */
const MAX_DAYS = 62;

/**
 * End-of-day balance for every day from `from` through `today`, the same figure the card shows (statement anchors, opening
 * balance, transfers). A credit card is drawn as what is owed, so spending moves its ribbon up. Empty when the account
 * has no known balance yet, so the page draws nothing instead of a made-up line.
 */
export function dailyBalanceSeries(
  account: FinancialAccount,
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
  from: string,
  today: string,
  credit = false,
): BalancePoint[] {
  const points: BalancePoint[] = [];
  for (let date = from, i = 0; date <= today && i < MAX_DAYS; date = addDaysISO(date, 1), i++) {
    const balance = effectiveAccountBalance(account, expenses, incomes, transfers, date);
    if (balance === null) return [];
    points.push({ date, label: formatDayMonth(date), value: credit && balance !== 0 ? -balance : balance });
  }
  return points;
}
