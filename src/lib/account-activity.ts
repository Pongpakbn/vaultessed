import { isInternalTransfer } from "@/lib/transaction-analysis";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";

export type AccountActivity = {
  accountId: string;
  /** Incomes tagged to the account (not transfers). */
  moneyIn: number;
  /** Confirmed expenses tagged to the account (not transfers). */
  moneyOut: number;
  transferIn: number;
  transferOut: number;
  /** moneyIn − moneyOut + transferIn − transferOut. A movement for the month, not a balance. */
  net: number;
  entries: number;
};

const sum = (values: number[]) => values.reduce((total, value) => total + Math.round(value * 100), 0) / 100;
const inMonth = (iso: string, monthStart: string) => iso.slice(0, 7) === monthStart.slice(0, 7);

/**
 * How money moved through each account in one month. There is no per-account opening balance in
 * the data, so this is deliberately a movement ("เข้า/ออก") and never presented as a balance.
 * Rows without an account are counted in `unassigned` so the user can see what is missing.
 */
export function accountActivity(
  accounts: FinancialAccount[],
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
  monthStart: string,
): { rows: AccountActivity[]; unassigned: number } {
  const monthExpenses = expenses.filter(row => row.status === "confirmed" && !isInternalTransfer(row) && inMonth(row.expenseDate, monthStart));
  const monthIncomes = incomes.filter(row => !isInternalTransfer(row) && inMonth(row.incomeDate, monthStart));
  const monthTransfers = transfers.filter(row => inMonth(row.date, monthStart));
  const rows = accounts.map(account => {
    const out = monthExpenses.filter(row => row.analysis?.accountId === account.id);
    const into = monthIncomes.filter(row => row.analysis?.accountId === account.id);
    const tIn = monthTransfers.filter(row => row.toAccountId === account.id);
    const tOut = monthTransfers.filter(row => row.fromAccountId === account.id);
    const moneyIn = sum(into.map(row => row.amount));
    const moneyOut = sum(out.map(row => row.amount));
    const transferIn = sum(tIn.map(row => row.amount));
    const transferOut = sum(tOut.map(row => row.amount));
    return {
      accountId: account.id,
      moneyIn,
      moneyOut,
      transferIn,
      transferOut,
      net: sum([moneyIn, -moneyOut, transferIn, -transferOut]),
      entries: out.length + into.length + tIn.length + tOut.length,
    };
  });
  const unassigned = monthExpenses.filter(row => !row.analysis?.accountId).length + monthIncomes.filter(row => !row.analysis?.accountId).length;
  return { rows, unassigned };
}

/**
 * Current balance of one account: its opening balance (end of openingBalanceDate) plus tagged incomes,
 * minus tagged confirmed expenses, plus transfers in and minus transfers out, all dated after that day.
 * Null when the account has no opening balance (it would only be a guess).
 */
export function accountBalance(
  account: FinancialAccount,
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
): number | null {
  if (account.openingBalance == null || !account.openingBalanceDate) return null;
  const since = account.openingBalanceDate;
  const out = expenses.filter(row => row.status === "confirmed" && !isInternalTransfer(row) && row.analysis?.accountId === account.id && row.expenseDate > since);
  const into = incomes.filter(row => !isInternalTransfer(row) && row.analysis?.accountId === account.id && row.incomeDate > since);
  const tIn = transfers.filter(row => row.toAccountId === account.id && row.date > since);
  const tOut = transfers.filter(row => row.fromAccountId === account.id && row.date > since);
  return sum([account.openingBalance, ...into.map(r => r.amount), ...out.map(r => -r.amount), ...tIn.map(r => r.amount), ...tOut.map(r => -r.amount)]);
}
