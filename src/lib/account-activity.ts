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
 * the data, so this is deliberately a movement ("in/out") and never presented as a balance.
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

/** The anchor balance moved to the end of `through`: later entries added, or, for a day before the anchor, the ones in between taken back out. */
function balanceFromAnchor(
  accountId: string,
  anchorBalance: number,
  anchorDate: string,
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
  through?: string,
): number {
  const beforeAnchor = !!through && through < anchorDate;
  const between = (date: string) => beforeAnchor ? date > through && date <= anchorDate : date > anchorDate && (!through || date <= through);
  const out = expenses.filter(row => row.status === "confirmed" && !isInternalTransfer(row) && row.analysis?.accountId === accountId && between(row.expenseDate));
  const into = incomes.filter(row => !isInternalTransfer(row) && row.analysis?.accountId === accountId && between(row.incomeDate));
  const tIn = transfers.filter(row => row.toAccountId === accountId && between(row.date));
  const tOut = transfers.filter(row => row.fromAccountId === accountId && between(row.date));
  const moved = sum([...into.map(r => r.amount), ...out.map(r => -r.amount), ...tIn.map(r => r.amount), ...tOut.map(r => -r.amount)]);
  return sum([anchorBalance, beforeAnchor ? -moved : moved]);
}

/**
 * Current balance of one account: its opening balance (end of openingBalanceDate) plus tagged incomes,
 * minus tagged confirmed expenses, plus transfers in and minus transfers out, all dated after that day.
 * For a `through` before that day, the entries in between are taken back out instead.
 * Null when the account has no opening balance (it would only be a guess).
 */
export function accountBalance(
  account: FinancialAccount,
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
  /** Last day (inclusive, YYYY-MM-DD) to count; later entries are ignored. Omit to count everything. */
  through?: string,
): number | null {
  if (account.openingBalance == null || !account.openingBalanceDate) return null;
  return balanceFromAnchor(account.id, account.openingBalance, account.openingBalanceDate, expenses, incomes, transfers, through);
}

/**
 * Entries of this account dated ON its opening-balance day. The balance counts from the day after (the opening balance is
 * stated for the END of that day), so these are not inside it: this is how many rows a user may expect to move the balance
 * but do not. Shown next to the balance so the number is not read as a bug.
 */
export function sameDayUncounted(
  account: FinancialAccount,
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
): number {
  const day = account.openingBalanceDate;
  if (account.openingBalance == null || !day) return 0;
  return (
    expenses.filter(row => row.status === "confirmed" && !isInternalTransfer(row) && row.analysis?.accountId === account.id && row.expenseDate === day).length +
    incomes.filter(row => !isInternalTransfer(row) && row.analysis?.accountId === account.id && row.incomeDate === day).length +
    transfers.filter(row => (row.toAccountId === account.id || row.fromAccountId === account.id) && row.date === day).length
  );
}

export type StatementBalance = { balance: number; /** YYYY-MM-DD of the statement row it was read from. */ date: string };

/** Position of a row inside its statement ("page:index" row key), so rows of one day keep the PDF order. */
function statementRowOrder(rowKey: string | undefined): number {
  const [page, index] = (rowKey ?? "").split(":").map(Number);
  return (Number.isFinite(page) ? page : 0) * 100_000 + (Number.isFinite(index) ? index : 0);
}

/**
 * The balance a bank statement printed for this account on its newest row (on or before `through` when given).
 * A bank account is statement-only, so this is the real balance: nothing typed by hand can move it.
 * Null when no row of the account carries a statement balance.
 */
export function latestStatementBalance(
  account: FinancialAccount,
  expenses: Expense[],
  incomes: Income[],
  through?: string,
): StatementBalance | null {
  let best: { balance: number; date: string; at: string; order: number } | null = null;
  for (const row of [...expenses, ...incomes]) {
    const origin = row.statementOrigin;
    if (row.analysis?.accountId !== account.id || origin?.balance == null) continue;
    if (through && origin.date > through) continue;
    const candidate = { balance: origin.balance, date: origin.date, at: origin.occurred_at ?? "", order: statementRowOrder(origin.row_key) };
    if (!best || candidate.date > best.date || (candidate.date === best.date && (candidate.at > best.at || (candidate.at === best.at && candidate.order > best.order)))) best = candidate;
  }
  return best ? { balance: best.balance, date: best.date } : null;
}

/**
 * The balance of one account across every screen (Dashboard, Wallet, Accounts, Reports):
 * uses the newest statement-printed balance (on or before `through`) as an anchor checkpoint and
 * applies any post-statement tagged confirmed expenses, incomes, and transfers dated after `stated.date`;
 * otherwise falls back to `accountBalance` (opening balance + tagged rows + transfers).
 */
export function effectiveAccountBalance(
  account: FinancialAccount,
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
  through?: string,
): number | null {
  const stated = latestStatementBalance(account, expenses, incomes, through);
  if (stated) return balanceFromAnchor(account.id, stated.balance, stated.date, expenses, incomes, transfers, through);
  return accountBalance(account, expenses, incomes, transfers, through);
}

export type AccountsTotal =
  | { status: "none" }
  /** Some visible accounts have no opening balance, so a total would be partial. */
  | { status: "missing"; missing: FinancialAccount[] }
  | {
      status: "ready";
      total: number;
      accounts: number;
      /** Entries with no account dated between the oldest and newest opening balance: they may or may not already be inside one. Not counted. */
      ambiguous: number;
      /** Entries with no account dated after every opening balance: counted in the total. */
      unassignedCounted: number;
      /** Newest statement row behind a bank balance (YYYY-MM-DD), or null when no account is read from a statement. */
      latestStatementDate: string | null;
    };

/** The day each account's balance is known from: its newest statement row, else its opening balance. */
function balanceDates(accounts: FinancialAccount[], expenses: Expense[], incomes: Income[], today: string) {
  const statementDates: string[] = [];
  const known: string[] = [];
  const missing: FinancialAccount[] = [];
  for (const account of accounts) {
    const statementDate = latestStatementBalance(account, expenses, incomes, today)?.date;
    if (statementDate) statementDates.push(statementDate);
    const date = statementDate ?? (account.openingBalance == null ? null : account.openingBalanceDate);
    if (date) known.push(date);
    else missing.push(account);
  }
  return { known: known.sort(), missing, latestStatementDate: statementDates.sort().at(-1) ?? null };
}

export type UnassignedEntries = {
  /** Incomes minus confirmed expenses of the counted entries. */
  net: number;
  /** Entries dated after every account's balance: they are in none of those balances, so they change the total. */
  counted: number;
  /** Later than the oldest balance only: they may already be in one, or belong to an account without a balance. */
  notCounted: number;
};

/** The one rule for entries without an account, shared by the total of all accounts and net worth. `accounts` are the visible ones. */
export function unassignedEntries(accounts: FinancialAccount[], expenses: Expense[], incomes: Income[], today: string): UnassignedEntries {
  const { known, missing } = balanceDates(accounts, expenses, incomes, today);
  if (!known.length) return { net: 0, counted: 0, notCounted: 0 };
  const oldest = known[0];
  const newest = known[known.length - 1];
  const entries = [
    ...expenses.filter(row => row.status === "confirmed").map(row => ({ row, date: row.expenseDate, amount: -row.amount })),
    ...incomes.map(row => ({ row, date: row.incomeDate, amount: row.amount })),
  ].filter(({ row, date }) => !isInternalTransfer(row) && !row.analysis?.accountId && date > oldest && date <= today);
  const counted = missing.length ? [] : entries.filter(({ date }) => date > newest);
  return { net: sum(counted.map(({ amount }) => amount)), counted: counted.length, notCounted: entries.length - counted.length };
}

/**
 * Money across all visible accounts as of `today`. A bank account with statement rows counts at the balance its newest
 * statement row printed (a statement date stands in for its opening-balance date); every other account needs an opening balance.
 * Entries without an account dated after the newest opening balance certainly happened after every opening
 * balance, so they are counted; entries before that, but after the oldest one, cannot be placed and are only counted
 * in `ambiguous`. Hidden accounts are left out. Pending, cancelled and linked transfer legs never count.
 */
export function accountsTotal(
  accounts: FinancialAccount[],
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
  today: string,
  options?: { excludeOffBudget?: boolean },
): AccountsTotal {
  const visible = accounts.filter(a => {
    if (a.archivedAt) return false;
    if (options?.excludeOffBudget) {
      const kind = a.kind as string | undefined;
      if (kind === "savings" || kind === "investment") return false;
    }
    return true;
  });
  if (!visible.length) return { status: "none" };
  const dates = balanceDates(visible, expenses, incomes, today);
  if (dates.missing.length) return { status: "missing", missing: dates.missing };
  const cents = visible.reduce((total, a) => total + Math.round((effectiveAccountBalance(a, expenses, incomes, transfers, today) ?? 0) * 100), 0);
  const unassigned = unassignedEntries(visible, expenses, incomes, today);
  return { status: "ready", total: (cents + Math.round(unassigned.net * 100)) / 100, accounts: visible.length, ambiguous: unassigned.notCounted, unassignedCounted: unassigned.counted, latestStatementDate: dates.latestStatementDate };
}
