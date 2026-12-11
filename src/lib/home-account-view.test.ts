import { describe, expect, it } from "vitest";
import { accountMonthView, homeTabAccounts, resolveHomeAccount, unassignedThisMonth } from "./home-account-view";
import { summarizeMonth } from "@/lib/data/dashboard-core";
import type { AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";

const analysis = (accountId: string | null, kind: TransactionAnalysis["kind"] = "normal", extra: Partial<TransactionAnalysis> = {}): TransactionAnalysis => ({ category: null, kind, accountId, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null, ...extra });
const expense = (id: string, amount: number, date: string, account: string | null, extra: Partial<Expense> = {}): Expense => ({ id, userId: "u", amount, merchantName: null, expenseDate: date, category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: "", analysis: analysis(account), ...extra });
const income = (id: string, amount: number, date: string, account: string | null, extra: Partial<Income> = {}): Income => ({ id, userId: "u", amount, incomeDate: date, incomeType: "อื่น ๆ", source: "web", note: null, createdAt: "", analysis: analysis(account), ...extra });
const month = "2026-10-01";
const expenses = [expense("a", 100, "2026-10-03", "scb"), expense("b", 250.5, "2026-10-04", "card"), expense("c", 40, "2026-10-05", null), expense("t", 5000, "2026-10-06", "scb", { analysis: analysis("scb", "transfer") }), expense("old", 7, "2026-09-30", "scb")];
const incomes = [income("s", 30000, "2026-10-01", "scb"), income("r", 20, "2026-10-07", "card", { analysis: analysis("card", "refund", { refundExpenseId: "b" }) }), income("n", 9, "2026-10-08", null), income("ti", 5000, "2026-10-06", "kbank", { analysis: analysis("kbank", "transfer") })];
const transfers: AccountTransfer[] = [{ id: "t1", fromAccountId: "scb", toAccountId: "kbank", amount: 5000, date: "2026-10-06", expenseId: "t", incomeId: "ti" }, { id: "t0", fromAccountId: "scb", toAccountId: "kbank", amount: 1, date: "2026-09-06", expenseId: null, incomeId: null }];

describe("accountMonthView", () => {
  it("counts only the account's own entries and shows transfers separately", () => {
    const view = accountMonthView(expenses, incomes, transfers, "scb", month);
    expect(view.monthlyExpense).toBe(100);
    expect(view.monthlyIncome).toBe(30000);
    expect(view.transferOut).toBe(5000);
    expect(view.transferIn).toBe(0);
  });
  it("lets a refund tagged to the card reduce the card's spending", () => {
    const view = accountMonthView(expenses, incomes, transfers, "card", month);
    expect(view.monthlyGrossExpense).toBe(250.5);
    expect(view.monthlyExpense).toBe(230.5);
  });
  it("adds transfers into the receiving account without touching its income", () => {
    const view = accountMonthView(expenses, incomes, transfers, "kbank", month);
    expect(view.transferIn).toBe(5000);
    expect(view.monthlyIncome).toBe(0);
  });
  it("splits the all-accounts spending into the account tabs plus entries with no account", () => {
    const all = summarizeMonth(expenses, incomes, month);
    const parts = ["scb", "card", "kbank"].reduce((sum, id) => sum + Math.round(accountMonthView(expenses, incomes, transfers, id, month).monthlyExpense * 100), 0);
    const unassigned = summarizeMonth(expenses.filter(e => !e.analysis?.accountId), incomes.filter(i => !i.analysis?.accountId), month).monthlyExpense;
    expect((parts + Math.round(unassigned * 100)) / 100).toBe(all.monthlyExpense);
  });
});

describe("tabs", () => {
  const acc = (id: string, extra: Partial<FinancialAccount> = {}): FinancialAccount => ({ id, name: id, ...extra });
  const keep = (list: FinancialAccount[]) => list;
  it("shows tabs only for two or more visible accounts", () => {
    expect(homeTabAccounts([acc("a")], keep)).toEqual([]);
    expect(homeTabAccounts([acc("a"), acc("b", { archivedAt: "2026-01-01T00:00:00Z" })], keep)).toEqual([]);
    expect(homeTabAccounts([acc("a"), acc("b")], keep)).toHaveLength(2);
  });
  it("falls back to all accounts when the remembered tab is gone or hidden", () => {
    const tabs = [acc("a"), acc("b")];
    expect(resolveHomeAccount("b", tabs)).toBe("b");
    expect(resolveHomeAccount("c", tabs)).toBe("all");
    expect(resolveHomeAccount(null, tabs)).toBe("all");
  });
});

describe("unassignedThisMonth", () => {
  it("counts confirmed non-transfer entries of the month without an account", () => {
    expect(unassignedThisMonth(expenses, incomes, month)).toBe(2);
    expect(unassignedThisMonth([expense("p", 1, "2026-10-02", null, { status: "pending" })], [], month)).toBe(0);
  });
});
