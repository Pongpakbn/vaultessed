import { todayInBangkok } from "@/lib/dates";
import { demoSeed } from "@/lib/mock-data";
import type { Budget, Expense, Income } from "@/types/finance";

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
