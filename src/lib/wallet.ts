import { effectiveAccountBalance } from "@/lib/account-activity";
import { categoryTotals } from "@/lib/finance-calc";
import { expenseCategory, incomeCategory, isInternalTransfer } from "@/lib/transaction-analysis";
import { cardStatementDue, type CardStatementDue } from "@/lib/card-statement";
import type { AccountKind, AccountTransfer, Expense, FinancialAccount, Income, RecurringBill } from "@/types/finance";
import type { InstallmentPayment, InstallmentPlan } from "@/lib/installments";
import { formatCategory } from "@/lib/format";

/** How a wallet card looks and what it is called. A bank account reads as a debit card. */
export type CardVariant = "credit" | "debit" | "cash" | "ewallet" | "other";

export const cardVariant = (kind: AccountKind | undefined): CardVariant =>
  kind === "credit_card" ? "credit" : kind === "bank" ? "debit" : kind === "cash" ? "cash" : kind === "ewallet" ? "ewallet" : "other";

export const CARD_TYPE_LABEL: Record<CardVariant, string> = { credit: "Credit card", debit: "Debit card", cash: "Cash", ewallet: "E-wallet", other: "Account" };

/** "•••• 4821" for an account with last digits, otherwise null (nothing is invented). */
export const maskedNumber = (account: FinancialAccount): string | null => account.numberLast4 ? `•••• ${account.numberLast4}` : null;

export type WalletCardSummary = {
  variant: CardVariant;
  /** Balance (a credit card's balance is zero or negative). Null when no opening balance is set. */
  balance: number | null;
  /** Credit cards: what is owed now (never negative). */
  owed: number | null;
  /** Credit cards: the cycle figures, or what still needs setting up. */
  statement: CardStatementDue | null;
};

/** The numbers printed on one card. */
export function walletCardSummary(account: FinancialAccount, expenses: Expense[], incomes: Income[], transfers: AccountTransfer[], today: string): WalletCardSummary {
  const variant = cardVariant(account.kind);
  const balance = effectiveAccountBalance(account, expenses, incomes, transfers, today);
  return {
    variant,
    balance,
    owed: variant === "credit" && balance !== null ? Math.max(0, -Math.round(balance * 100)) / 100 : null,
    statement: variant === "credit" ? cardStatementDue(account, expenses, incomes, transfers, today) : null,
  };
}

/** Bills shown for one account: paid from it, or paying it when it is a card. */
export const billsForAccount = <T extends Pick<RecurringBill, "accountId" | "cardAccountId">>(bills: T[], accountId: string): T[] =>
  bills.filter(bill => bill.accountId === accountId || bill.cardAccountId === accountId);

/** Installment plans paid with one account. */
export const plansForAccount = <T extends Pick<InstallmentPlan, "accountId">>(plans: T[], accountId: string): T[] =>
  plans.filter(plan => plan.accountId === accountId);

export type PlanProgress = { paid: number; total: number; /** The next unpaid term, or null once every term is paid. */ next: { dueDate: string; amount: number } | null };

/** How far along an installment plan is: terms paid out of all, and the next one due. */
export function planProgress(plan: Pick<InstallmentPlan, "id" | "terms">, payments: Pick<InstallmentPayment, "planId" | "dueDate">[]): PlanProgress {
  const paidDates = new Set(payments.filter(payment => payment.planId === plan.id).map(payment => payment.dueDate));
  const unpaid = plan.terms.filter(term => !paidDates.has(term.dueDate)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return { paid: plan.terms.length - unpaid.length, total: plan.terms.length, next: unpaid[0] ?? null };
}

export type WalletEntry = { id: string; date: string; label: string; amount: number; direction: "in" | "out" };
export type AccountDetail = {
  /** Newest entries tagged with the account, at most `limit`. */
  recent: WalletEntry[];
  /** This month's spending per category, highest first, at most five. */
  topCategories: { category: string; total: number }[];
  /** This month's spending across all categories (the base for each category's share). */
  monthSpend: number;
  /** Entries tagged with the account this month (transfers between accounts are not counted). */
  monthCount: number;
  /** Date of the newest tagged entry, or null when there is none. */
  lastActivity: string | null;
  /** The running balance printed on the newest statement row of this account, with its date; null without one. A separate fact, never added to anything else. */
  statementBalance: { amount: number; date: string } | null;
};

/** The balance on the newest statement row (latest date, then latest position in the file) among the account's rows. */
export function latestStatementBalance(rows: readonly (Expense | Income)[]): { amount: number; date: string } | null {
  let best: { amount: number; date: string; order: number } | null = null;
  for (const row of rows) {
    const origin = row.statementOrigin;
    if (!origin || origin.balance == null) continue;
    const [page = 0, index = 0] = (origin.row_key ?? "").split(":").map(Number);
    const order = (Number.isFinite(page) ? page : 0) * 100000 + (Number.isFinite(index) ? index : 0);
    if (!best || origin.date > best.date || (origin.date === best.date && order > best.order)) best = { amount: origin.balance, date: origin.date, order };
  }
  return best ? { amount: best.amount, date: best.date } : null;
}

type AccountEntry = WalletEntry & { createdAt: string; transfer: boolean };

/** Every expense and income tagged with the account, newest first. */
function accountEntries(accountId: string, expenses: Expense[], incomes: Income[]): AccountEntry[] {
  const mineOut = expenses.filter(row => row.analysis?.accountId === accountId && row.status !== "cancelled");
  const mineIn = incomes.filter(row => row.analysis?.accountId === accountId);
  return [
    ...mineOut.map(row => ({ id: row.id, date: row.expenseDate, label: row.merchantName?.trim() || formatCategory(expenseCategory(row)), amount: row.amount, direction: "out" as const, createdAt: row.createdAt, transfer: isInternalTransfer(row) })),
    ...mineIn.map(row => ({ id: row.id, date: row.incomeDate, label: row.source?.trim() || formatCategory(incomeCategory(row)), amount: row.amount, direction: "in" as const, createdAt: row.createdAt, transfer: isInternalTransfer(row) })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

/** What the detail panel shows for one account, from entries tagged with it. */
export function accountDetail(accountId: string, expenses: Expense[], incomes: Income[], monthStart: string, limit = 5): AccountDetail {
  const month = monthStart.slice(0, 7);
  const mineOut = expenses.filter(row => row.analysis?.accountId === accountId && row.status !== "cancelled");
  const mineIn = incomes.filter(row => row.analysis?.accountId === accountId);
  const entries = accountEntries(accountId, expenses, incomes);
  return {
    recent: entries.slice(0, limit).map(entry => ({ id: entry.id, date: entry.date, label: entry.label, amount: entry.amount, direction: entry.direction })),
    topCategories: categoryTotals(mineOut.filter(row => row.expenseDate.startsWith(month))).slice(0, 5),
    monthSpend: categoryTotals(mineOut.filter(row => row.expenseDate.startsWith(month))).reduce((sum, row) => sum + Math.max(0, Math.round(row.total * 100)), 0) / 100,
    monthCount: [...mineOut, ...mineIn].filter(row => !isInternalTransfer(row) && ("expenseDate" in row ? row.expenseDate : row.incomeDate).startsWith(month)).length,
    lastActivity: entries[0]?.date ?? null,
    statementBalance: latestStatementBalance([...mineOut, ...mineIn]),
  };
}

export type AccountFeedEntry = WalletEntry & { /** Money moved between the user's own accounts. */ transfer: boolean };

/**
 * The account's money in and out, newest first, for its "Transactions" tab: tagged expenses and incomes, plus transfers
 * whose leg on this account has no expense or income row yet (a linked leg is already one of those rows, so listing
 * the transfer too would show the same money twice).
 */
export function accountFeed(accountId: string, expenses: Expense[], incomes: Income[], transfers: AccountTransfer[], accountName: (id: string) => string): AccountFeedEntry[] {
  const entries: (AccountFeedEntry & { createdAt: string })[] = accountEntries(accountId, expenses, incomes);
  for (const transfer of transfers) {
    if (transfer.fromAccountId === accountId && !transfer.expenseId) entries.push({ id: `transfer-out-${transfer.id}`, date: transfer.date, label: `Transfer to ${accountName(transfer.toAccountId)}`, amount: transfer.amount, direction: "out", createdAt: "", transfer: true });
    if (transfer.toAccountId === accountId && !transfer.incomeId) entries.push({ id: `transfer-in-${transfer.id}`, date: transfer.date, label: `Transfer from ${accountName(transfer.fromAccountId)}`, amount: transfer.amount, direction: "in", createdAt: "", transfer: true });
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map(({ id, date, label, amount, direction, transfer }) => ({ id, date, label, amount, direction, transfer }));
}

/** One of six accent tones a card can wear (maps to the chart categorical colours). */
export type CardAccentSlot = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * The accent tone of a card. With a non-negative integer `index` (its place in the sorted wallet) neighbours
 * always get consecutive, distinct tones; otherwise the tone comes from a stable hash of the account id.
 */
export function cardAccentSlot(accountId: string, index?: number): CardAccentSlot {
  if (index !== undefined && Number.isInteger(index) && index >= 0) return ((index % 6) + 1) as CardAccentSlot;
  let hash = 0;
  for (let i = 0; i < accountId.length; i++) hash = (hash * 31 + accountId.charCodeAt(i)) >>> 0;
  return ((hash % 6) + 1) as CardAccentSlot;
}
