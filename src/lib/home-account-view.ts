import { summarizeMonth, type MonthSummary } from "@/lib/data/dashboard-core";
import { isInternalTransfer } from "@/lib/transaction-analysis";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";

/** Key the home page remembers the chosen account tab under. */
export const HOME_ACCOUNT_STORAGE_KEY = "vaultessed:home-account";
export const ALL_ACCOUNTS = "all";

/** The tabs: visible accounts in the order used everywhere. Fewer than two accounts means no tabs. */
export const homeTabAccounts = (accounts: FinancialAccount[], sort: (list: FinancialAccount[]) => FinancialAccount[]): FinancialAccount[] => {
  const visible = sort(accounts.filter(a => !a.archivedAt));
  return visible.length >= 2 ? visible : [];
};

/** The remembered tab if it still points at a visible account; otherwise all accounts. */
export const resolveHomeAccount = (remembered: string | null, tabs: FinancialAccount[]): string =>
  remembered && tabs.some(a => a.id === remembered) ? remembered : ALL_ACCOUNTS;

export type AccountMonthView = MonthSummary & { transferIn: number; transferOut: number };

/**
 * The month for one account: only entries tagged with it. Transfers are shown on their own and are never part of
 * income or spending. Refunds tagged with the account reduce its spending, like they do for all accounts.
 */
export function accountMonthView(expenses: Expense[], incomes: Income[], transfers: AccountTransfer[], accountId: string, monthStart: string): AccountMonthView {
  const mine = <T extends { analysis?: { accountId: string | null } }>(rows: T[]) => rows.filter(row => row.analysis?.accountId === accountId);
  const summary = summarizeMonth(mine(expenses), mine(incomes), monthStart);
  const month = monthStart.slice(0, 7);
  const cents = (rows: AccountTransfer[]) => rows.reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;
  const inMonth = transfers.filter(t => t.date.slice(0, 7) === month);
  return { ...summary, transferIn: cents(inMonth.filter(t => t.toAccountId === accountId)), transferOut: cents(inMonth.filter(t => t.fromAccountId === accountId)) };
}

/** Confirmed, non-transfer entries of this month that no account has been chosen for. */
export function unassignedThisMonth(expenses: Expense[], incomes: Income[], monthStart: string): number {
  const month = monthStart.slice(0, 7);
  return expenses.filter(e => e.status === "confirmed" && !isInternalTransfer(e) && !e.analysis?.accountId && e.expenseDate.slice(0, 7) === month).length
    + incomes.filter(i => !isInternalTransfer(i) && !i.analysis?.accountId && i.incomeDate.slice(0, 7) === month).length;
}
