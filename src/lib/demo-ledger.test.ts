import { describe, expect, it, vi } from "vitest";

describe("shared demo ledger", () => {
  it("publishes expense and income edits to every subscriber without mutating seed data", async () => {
    vi.resetModules();
    const ledger = await import("./demo-ledger");
    const original = ledger.getDemoLedger();
    const notify = vi.fn();
    const unsubscribe = ledger.subscribeDemoLedger(notify);
    const expense = { ...original.expenses[0], id: "new-demo-expense", amount: 55 };
    ledger.setDemoExpenses(rows => [expense, ...rows]);
    expect(ledger.getDemoLedger().expenses[0]).toEqual(expense);
    expect(original.expenses.some(row => row.id === expense.id)).toBe(false);
    expect(ledger.getDemoLedger().incomes).toBe(original.incomes);
    const income = { ...original.incomes[0], id: "new-demo-income", amount: 100 };
    ledger.setDemoIncomes(rows => [income, ...rows]);
    expect(ledger.getDemoLedger().incomes[0]).toEqual(income);
    expect(notify).toHaveBeenCalledTimes(2);
    unsubscribe();
    ledger.setDemoExpenses(original.expenses);
    expect(notify).toHaveBeenCalledTimes(2);
  });
});
