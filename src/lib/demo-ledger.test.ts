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

  async function load() {
    vi.resetModules();
    const ledger = await import("./demo-ledger");
    const accounts = await import("./demo-accounts");
    return { ledger, accounts };
  }

  it("saves an analysis, bulk categorizes and bulk sets accounts, skipping linked rows", async () => {
    const { ledger } = await load();
    const [a, b] = ledger.getDemoLedger().expenses;
    const notify = vi.fn();
    ledger.subscribeDemoLedger(notify);
    ledger.saveDemoTransactionAnalysis("expense", a.id, "ของใช้", "acc-demo-3", "after");
    const saved = ledger.getDemoLedger().expenses.find(r => r.id === a.id)!.analysis!;
    expect(saved).toMatchObject({ category: "ของใช้", accountId: "acc-demo-3", accountName: "เงินสด", balanceTreatment: "after", kind: "normal" });
    expect(notify).toHaveBeenCalled();
    expect(ledger.bulkDemoCategorize("expense", [a.id, b.id, "missing"], "อาหาร")).toBe(2);
    expect(ledger.bulkDemoSetAccount("expense", [a.id, b.id], "acc-demo-1")).toBe(2);
    const rows = ledger.getDemoLedger().expenses.filter(r => [a.id, b.id].includes(r.id));
    expect(rows.every(r => r.analysis?.category === "อาหาร" && r.analysis.accountName === "SCB ออมทรัพย์")).toBe(true);
    ledger.recordDemoTransferLink("acc-demo-2", "acc-demo-1", 10, "2026-01-01", a.id, null);
    expect(ledger.bulkDemoCategorize("expense", [a.id], "x")).toBe(0);
  });

  it("links and unlinks a transfer on both ledger rows and the demo account", async () => {
    const { ledger, accounts } = await load();
    const [exp] = ledger.getDemoLedger().expenses;
    const [inc] = ledger.getDemoLedger().incomes;
    ledger.recordDemoTransferLink("acc-demo-2", "acc-demo-1", 100, "2026-01-01", exp.id, inc.id);
    const transfer = accounts.getDemoTransfers()[0];
    expect(transfer).toMatchObject({ expenseId: exp.id, incomeId: inc.id });
    expect(ledger.getDemoLedger().expenses.find(r => r.id === exp.id)!.analysis).toMatchObject({ kind: "transfer", transferId: transfer.id, accountId: "acc-demo-2" });
    expect(ledger.getDemoLedger().incomes.find(r => r.id === inc.id)!.analysis).toMatchObject({ kind: "transfer", transferId: transfer.id, accountId: "acc-demo-1" });
    ledger.removeDemoTransferLink(transfer.id);
    expect(accounts.getDemoTransfers().some(t => t.id === transfer.id)).toBe(false);
    expect(ledger.getDemoLedger().expenses.find(r => r.id === exp.id)!.analysis).toMatchObject({ kind: "normal", transferId: null });
    expect(ledger.getDemoLedger().incomes.find(r => r.id === inc.id)!.analysis).toMatchObject({ kind: "normal", transferId: null });
  });

  it("attaches a single leg to an existing transfer", async () => {
    const { ledger, accounts } = await load();
    const [exp] = ledger.getDemoLedger().expenses;
    const existing = accounts.getDemoTransfers()[0];
    ledger.linkDemoTransferLeg(existing.id, "expense", exp.id);
    expect(accounts.getDemoTransfers()[0].expenseId).toBe(exp.id);
    expect(ledger.getDemoLedger().expenses.find(r => r.id === exp.id)!.analysis).toMatchObject({ kind: "transfer", transferId: existing.id });
  });

  it("records a refund against an existing income or as a new income, and clears it", async () => {
    const { ledger } = await load();
    const [exp] = ledger.getDemoLedger().expenses;
    const [inc] = ledger.getDemoLedger().incomes;
    ledger.recordDemoRefund(exp.id, { incomeId: inc.id });
    expect(ledger.getDemoLedger().incomes.find(r => r.id === inc.id)!.analysis).toMatchObject({ kind: "refund", refundExpenseId: exp.id, refundCategory: exp.category });
    ledger.clearDemoRefundLink(inc.id);
    expect(ledger.getDemoLedger().incomes.find(r => r.id === inc.id)!.analysis).toMatchObject({ kind: "normal", refundExpenseId: null, refundCategory: null });
    const before = ledger.getDemoLedger().incomes.length;
    ledger.recordDemoRefund(exp.id, { amount: 5, date: "2026-01-02" });
    const added = ledger.getDemoLedger().incomes[0];
    expect(ledger.getDemoLedger().incomes.length).toBe(before + 1);
    expect(added).toMatchObject({ amount: 5, incomeDate: "2026-01-02", source: "web", incomeType: "เงินคืน" });
    expect(added.analysis).toMatchObject({ kind: "refund", refundExpenseId: exp.id });
  });
});
