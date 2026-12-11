import { accountBalance } from "@/lib/account-activity";
import { categoryTotals } from "@/lib/finance-calc";
import { expenseCategory, incomeCategory, isInternalTransfer } from "@/lib/transaction-analysis";
import { cardStatementDue, type CardStatementDue } from "@/lib/card-statement";
import type { AccountKind, AccountTransfer, Expense, FinancialAccount, Income, RecurringBill } from "@/types/finance";
import type { InstallmentPlan } from "@/lib/installments";

/** How a wallet card looks and what it is called. A bank account reads as a debit card. */
export type CardVariant = "credit" | "debit" | "cash" | "ewallet" | "other";

export const cardVariant = (kind: AccountKind | undefined): CardVariant =>
  kind === "credit_card" ? "credit" : kind === "bank" ? "debit" : kind === "cash" ? "cash" : kind === "ewallet" ? "ewallet" : "other";

export const CARD_TYPE_LABEL: Record<CardVariant, string> = { credit: "บัตรเครดิต", debit: "บัตรเดบิต", cash: "เงินสด", ewallet: "e-wallet", other: "บัญชี" };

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
  const balance = accountBalance(account, expenses, incomes, transfers, today);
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

export type WalletEntry = { id: string; date: string; label: string; amount: number; direction: "in" | "out" };
export type AccountDetail = {
  /** Newest entries tagged with the account, at most `limit`. */
  recent: WalletEntry[];
  /** This month's spending per category, highest first, at most three. */
  topCategories: { category: string; total: number }[];
  /** Entries tagged with the account this month (transfers between accounts are not counted). */
  monthCount: number;
  /** Date of the newest tagged entry, or null when there is none. */
  lastActivity: string | null;
};

/** What the detail panel shows for one account, from entries tagged with it. */
export function accountDetail(accountId: string, expenses: Expense[], incomes: Income[], monthStart: string, limit = 5): AccountDetail {
  const month = monthStart.slice(0, 7);
  const mineOut = expenses.filter(row => row.analysis?.accountId === accountId && row.status !== "cancelled");
  const mineIn = incomes.filter(row => row.analysis?.accountId === accountId);
  const entries: (WalletEntry & { createdAt: string })[] = [
    ...mineOut.map(row => ({ id: row.id, date: row.expenseDate, label: row.merchantName?.trim() || expenseCategory(row), amount: row.amount, direction: "out" as const, createdAt: row.createdAt })),
    ...mineIn.map(row => ({ id: row.id, date: row.incomeDate, label: row.source?.trim() || incomeCategory(row), amount: row.amount, direction: "in" as const, createdAt: row.createdAt })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return {
    recent: entries.slice(0, limit).map(entry => ({ id: entry.id, date: entry.date, label: entry.label, amount: entry.amount, direction: entry.direction })),
    topCategories: categoryTotals(mineOut.filter(row => row.expenseDate.startsWith(month))).slice(0, 3),
    monthCount: [...mineOut, ...mineIn].filter(row => !isInternalTransfer(row) && ("expenseDate" in row ? row.expenseDate : row.incomeDate).startsWith(month)).length,
    lastActivity: entries[0]?.date ?? null,
  };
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
