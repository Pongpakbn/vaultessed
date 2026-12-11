import { HINT_COUNTERPART_KIND, matchTransferHint, TRANSFER_HINTS, type TransferHint, type TransferHintKind } from "@/lib/statements/transfer-hints";
import type { Expense, FinancialAccount, Income } from "@/types/finance";

export type TransferPair = { expense: Expense; income: Income };
export type TransferSingle =
  | { direction: "expense"; row: Expense; hint: TransferHintKind; counterpartId: string | null }
  | { direction: "income"; row: Income; hint: TransferHintKind; counterpartId: string | null };

export type TransferSuggestions = {
  /** One expense and one income that match only each other: safe to confirm together. */
  confident: TransferPair[];
  /** Matches that compete with another candidate: shown one by one, the user picks the right one. */
  ambiguous: TransferPair[];
  /** One leg whose wording says it is an own-account transfer, with no matching other leg. */
  singles: TransferSingle[];
};

export type TransferMatchInput = {
  expenses: Expense[];
  incomes: Income[];
  accounts: FinancialAccount[];
  /** Expenses that pay a bill or an installment: those are never transfers. */
  paidExpenseIds: ReadonlySet<string>;
  /** Rejected suggestions: a pair has both ids, a single leg one. */
  dismissals: readonly { expenseId: string | null; incomeId: string | null }[];
  today: string;
  /** First day (inclusive) to look at. */
  windowStart: string;
  hints?: readonly TransferHint[];
};

export const TRANSFER_MATCH_DAYS = 3;
const DAY = 86_400_000;
const cents = (value: number) => Math.round(value * 100);
const daysApart = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY;

/**
 * Finds entries that are probably one transfer between two of the user's accounts, so they are not counted as
 * spending and income. Pure. Everything it returns is only a suggestion: nothing is linked until the user confirms.
 */
export function findTransferSuggestions(input: TransferMatchInput): TransferSuggestions {
  const visible = new Set(input.accounts.filter(a => !a.archivedAt).map(a => a.id));
  const dismissedLegs = new Set<string>();
  const dismissedPairs = new Set<string>();
  for (const d of input.dismissals) {
    if (d.expenseId && d.incomeId) dismissedPairs.add(`${d.expenseId}|${d.incomeId}`);
    else dismissedLegs.add((d.expenseId ?? d.incomeId)!);
  }
  const refundedExpenseIds = new Set(input.incomes.map(i => i.analysis?.refundExpenseId).filter((id): id is string => !!id));
  const inWindow = (date: string) => date >= input.windowStart && date <= input.today;
  const usable = (row: Expense | Income) => !!row.analysis?.accountId && visible.has(row.analysis.accountId) && row.analysis.kind === "normal" && !dismissedLegs.has(row.id);

  const expenses = input.expenses.filter(e => e.status === "confirmed" && usable(e) && inWindow(e.expenseDate) && !input.paidExpenseIds.has(e.id) && !refundedExpenseIds.has(e.id));
  const incomes = input.incomes.filter(i => usable(i) && inWindow(i.incomeDate));

  const incomesFor = new Map<string, Income[]>();
  const expensesFor = new Map<string, Expense[]>();
  for (const expense of expenses) {
    const matches = incomes.filter(income =>
      income.analysis!.accountId !== expense.analysis!.accountId && cents(income.amount) === cents(expense.amount)
      && daysApart(income.incomeDate, expense.expenseDate) <= TRANSFER_MATCH_DAYS && !dismissedPairs.has(`${expense.id}|${income.id}`));
    if (!matches.length) continue;
    incomesFor.set(expense.id, matches);
    for (const income of matches) expensesFor.set(income.id, [...(expensesFor.get(income.id) ?? []), expense]);
  }

  const confident: TransferPair[] = [];
  const ambiguous: TransferPair[] = [];
  const paired = new Set<string>();
  for (const expense of expenses) {
    for (const income of incomesFor.get(expense.id) ?? []) {
      paired.add(expense.id); paired.add(income.id);
      const alone = incomesFor.get(expense.id)!.length === 1 && expensesFor.get(income.id)!.length === 1;
      (alone ? confident : ambiguous).push({ expense, income });
    }
  }
  const byNewest = (a: TransferPair, b: TransferPair) => b.expense.expenseDate.localeCompare(a.expense.expenseDate) || a.expense.id.localeCompare(b.expense.id);
  confident.sort(byNewest); ambiguous.sort(byNewest);

  const hints = input.hints ?? TRANSFER_HINTS;
  const counterpartFor = (kind: TransferHintKind, ownAccountId: string) => {
    const wanted = HINT_COUNTERPART_KIND[kind];
    if (!wanted) return null;
    const options = input.accounts.filter(a => !a.archivedAt && a.kind === wanted && a.id !== ownAccountId);
    return options.length === 1 ? options[0].id : null;
  };
  const singles: TransferSingle[] = [];
  for (const row of expenses) {
    if (paired.has(row.id)) continue;
    const hint = matchTransferHint(`${row.statementOrigin?.description ?? ""} ${row.merchantName ?? ""} ${row.note ?? ""}`, "expense", hints);
    if (hint) singles.push({ direction: "expense", row, hint, counterpartId: counterpartFor(hint, row.analysis!.accountId!) });
  }
  for (const row of incomes) {
    if (paired.has(row.id)) continue;
    const hint = matchTransferHint(`${row.statementOrigin?.description ?? ""} ${row.note ?? ""}`, "income", hints);
    if (hint) singles.push({ direction: "income", row, hint, counterpartId: counterpartFor(hint, row.analysis!.accountId!) });
  }
  singles.sort((a, b) => {
    const da = a.direction === "expense" ? a.row.expenseDate : a.row.incomeDate;
    const db = b.direction === "expense" ? b.row.expenseDate : b.row.incomeDate;
    return db.localeCompare(da) || a.row.id.localeCompare(b.row.id);
  });
  return { confident, ambiguous, singles };
}

export const transferSuggestionCount = (s: TransferSuggestions) => s.confident.length + s.ambiguous.length + s.singles.length;
