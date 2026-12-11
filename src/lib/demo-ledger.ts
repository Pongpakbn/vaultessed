import { todayInBangkok } from "@/lib/dates";
import { getDemoAccounts, getDemoTransfers, insertDemoTransfer, patchDemoTransfer, removeDemoTransfer } from "@/lib/demo-accounts";
import { demoSeed } from "@/lib/mock-data";
import type { Budget, Expense, Income, TransactionAnalysis } from "@/types/finance";

// In-memory only: demo edits survive client navigation, never reach Supabase,
// and reset on reload. Every screen reads the same snapshot.
let day = todayInBangkok();
let snapshot = demoSeed(day);
let edited = false;
const listeners = new Set<() => void>();
/** The current snapshot. An unedited ledger follows the calendar (a long-running server moves to the new day's
 *  demo rows, the same ones the browser builds); one with demo edits keeps them until reload. Stable between
 *  calls on the same day, as useSyncExternalStore requires. */
export const getDemoLedger = () => {
  if (!edited) {
    const today = todayInBangkok();
    if (today !== day) { day = today; snapshot = demoSeed(today); }
  }
  return snapshot;
};
export function subscribeDemoLedger(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function setDemoExpenses(update: Expense[] | ((rows: Expense[]) => Expense[])) {
  edited = true;
  snapshot = { ...snapshot, expenses: typeof update === "function" ? update(snapshot.expenses) : update };
  listeners.forEach(listener => listener());
}
export function setDemoIncomes(update: Income[] | ((rows: Income[]) => Income[])) {
  edited = true;
  snapshot = { ...snapshot, incomes: typeof update === "function" ? update(snapshot.incomes) : update };
  listeners.forEach(listener => listener());
}

/** Replace only the selected month; navigation must retain other months' budgets. */
export function setDemoMonthBudgets(month: string, update: Budget[] | ((rows: Budget[]) => Budget[])) {
  const rows = snapshot.budgets.filter(row => row.monthStart === month);
  edited = true;
  snapshot = { ...snapshot, budgets: [
    ...snapshot.budgets.filter(row => row.monthStart !== month),
    ...(typeof update === "function" ? update(rows) : update),
  ] };
  listeners.forEach(listener => listener());
}

type Direction = "expense" | "income";
type Row = Expense | Income;

const blankAnalysis = (): TransactionAnalysis => ({ category: null, kind: "normal", accountId: null, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null });
const eligible = (row: Row) => (!row.analysis || row.analysis.kind === "normal") && (!("status" in row) || row.status !== "cancelled");
const accountName = (id: string | null) => (id ? getDemoAccounts().find(a => a.id === id)?.name ?? null : null);

/** Apply `change` to the analysis of every row whose id is in `ids` (and passes `where`); returns how many changed. */
function patchAnalysis(direction: Direction, ids: string[], change: (analysis: TransactionAnalysis, row: Row) => Partial<TransactionAnalysis>, where: (row: Row) => boolean = () => true) {
  const wanted = new Set(ids);
  let count = 0;
  const apply = <T extends Row>(rows: T[]): T[] => rows.map(row => {
    if (!wanted.has(row.id) || !where(row)) return row;
    count++;
    const base = row.analysis ?? blankAnalysis();
    return { ...row, analysis: { ...base, ...change(base, row) } };
  });
  if (direction === "expense") setDemoExpenses(apply); else setDemoIncomes(apply);
  return count;
}

export function saveDemoTransactionAnalysis(direction: Direction, id: string, category: string | null, accountId: string | null, balanceTreatment: TransactionAnalysis["balanceTreatment"] | null) {
  patchAnalysis(direction, [id], base => ({
    category, accountId: accountId || null, accountName: accountName(accountId || null),
    balanceTreatment: balanceTreatment ?? base.balanceTreatment,
  }));
}
export function bulkDemoCategorize(direction: Direction, ids: string[], category: string): number {
  return patchAnalysis(direction, ids, () => ({ category }), eligible);
}
export function bulkDemoSetAccount(direction: Direction, ids: string[], accountId: string): number {
  return patchAnalysis(direction, ids, () => ({ accountId, accountName: accountName(accountId) }), eligible);
}

export function recordDemoTransferLink(from: string, to: string, amount: number, date: string, expenseId: string | null, incomeId: string | null) {
  const id = `trf-demo-${crypto.randomUUID().slice(0, 8)}`;
  insertDemoTransfer({ id, fromAccountId: from, toAccountId: to, amount, date, expenseId, incomeId });
  if (expenseId) patchAnalysis("expense", [expenseId], () => ({ kind: "transfer", transferId: id, accountId: from, accountName: accountName(from) }));
  if (incomeId) patchAnalysis("income", [incomeId], () => ({ kind: "transfer", transferId: id, accountId: to, accountName: accountName(to) }));
}
export function linkDemoTransferLeg(transferId: string, direction: Direction, rowId: string) {
  const transfer = getDemoTransfers().find(t => t.id === transferId);
  if (!transfer) return;
  const accountId = direction === "expense" ? transfer.fromAccountId : transfer.toAccountId;
  patchDemoTransfer(transferId, direction === "expense" ? { expenseId: rowId } : { incomeId: rowId });
  patchAnalysis(direction, [rowId], () => ({ kind: "transfer", transferId, accountId, accountName: accountName(accountId) }));
}
export function removeDemoTransferLink(transferId: string) {
  removeDemoTransfer(transferId);
  const reset = (analysis: TransactionAnalysis): Partial<TransactionAnalysis> => ({ kind: analysis.transferId === transferId ? "normal" : analysis.kind, transferId: analysis.transferId === transferId ? null : analysis.transferId });
  for (const direction of ["expense", "income"] as const) {
    const ids = (direction === "expense" ? snapshot.expenses : snapshot.incomes).filter(r => r.analysis?.transferId === transferId).map(r => r.id);
    if (ids.length) patchAnalysis(direction, ids, reset);
  }
}

export function recordDemoRefund(expenseId: string, input: { incomeId: string } | { amount: number; date: string }) {
  const expense = snapshot.expenses.find(e => e.id === expenseId);
  const refundCategory = expense ? expense.analysis?.category || expense.category : null;
  const mark = (): Partial<TransactionAnalysis> => ({ kind: "refund", refundExpenseId: expenseId, refundCategory });
  if ("incomeId" in input) { patchAnalysis("income", [input.incomeId], mark); return; }
  const id = `demo-refund-${crypto.randomUUID().slice(0, 8)}`;
  const income: Income = {
    id, userId: expense?.userId ?? "demo", amount: input.amount, incomeDate: input.date, incomeType: "เงินคืน", source: "web",
    note: null, createdAt: new Date().toISOString(), analysis: { ...blankAnalysis(), ...mark() },
  };
  setDemoIncomes(rows => [income, ...rows]);
}
export function clearDemoRefundLink(incomeId: string) {
  patchAnalysis("income", [incomeId], () => ({ kind: "normal", refundExpenseId: null, refundCategory: null }));
}
