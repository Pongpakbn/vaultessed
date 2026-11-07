import { mockBudgets, mockExpenses, mockIncomes } from "@/lib/mock-data";
import type { Budget, Expense, Income } from "@/types/finance";

// In-memory only: demo edits survive client navigation, never reach Supabase,
// and reset on reload. Every screen reads the same snapshot.
let snapshot = { expenses: mockExpenses, incomes: mockIncomes, budgets: mockBudgets };
const listeners = new Set<() => void>();
export const getDemoLedger = () => snapshot;
export function subscribeDemoLedger(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function setDemoExpenses(update: Expense[] | ((rows: Expense[]) => Expense[])) {
  snapshot = { ...snapshot, expenses: typeof update === "function" ? update(snapshot.expenses) : update };
  listeners.forEach(listener => listener());
}
export function setDemoIncomes(update: Income[] | ((rows: Income[]) => Income[])) {
  snapshot = { ...snapshot, incomes: typeof update === "function" ? update(snapshot.incomes) : update };
  listeners.forEach(listener => listener());
}

/** Replace only the selected month; navigation must retain other months' budgets. */
export function setDemoMonthBudgets(month: string, update: Budget[] | ((rows: Budget[]) => Budget[])) {
  const rows = snapshot.budgets.filter(row => row.monthStart === month);
  snapshot = { ...snapshot, budgets: [
    ...snapshot.budgets.filter(row => row.monthStart !== month),
    ...(typeof update === "function" ? update(rows) : update),
  ] };
  listeners.forEach(listener => listener());
}
