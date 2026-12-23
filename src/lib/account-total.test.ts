import { describe, expect, it } from "vitest";
import { accountsTotal } from "./account-activity";
import type { AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";

const analysis = (accountId: string | null, kind: TransactionAnalysis["kind"] = "normal"): TransactionAnalysis => ({ category: null, kind, accountId, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null });
const acc = (id: string, openingBalance: number | null, date = "2026-10-01", extra: Partial<FinancialAccount> = {}): FinancialAccount => ({ id, name: id, openingBalance, openingBalanceDate: openingBalance == null ? null : date, ...extra });
const expense = (amount: number, date: string, accountId: string | null, extra: Partial<Expense> = {}): Expense => ({ id: `${amount}${date}${accountId}`, userId: "u", amount, merchantName: null, expenseDate: date, category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: "", analysis: analysis(accountId), ...extra });
const income = (amount: number, date: string, accountId: string | null): Income => ({ id: `i${amount}${date}${accountId}`, userId: "u", amount, incomeDate: date, incomeType: "อื่น ๆ", source: "web", note: null, createdAt: "", analysis: analysis(accountId) });
const today = "2026-10-20";

describe("accountsTotal", () => {
  it("has no total without accounts, and names the accounts missing an opening balance", () => {
    expect(accountsTotal([], [], [], [], today)).toEqual({ status: "none" });
    const result = accountsTotal([acc("a", 100), acc("b", null)], [], [], [], today);
    expect(result.status).toBe("missing");
    expect(result.status === "missing" && result.missing.map(a => a.id)).toEqual(["b"]);
  });
  it("sums a bank account and a card with negative debt", () => {
    const result = accountsTotal([acc("bank", 10000), acc("card", -3000)], [], [], [], today);
    expect(result).toMatchObject({ status: "ready", total: 7000, accounts: 2 });
  });
  it("counts entries with no account only after every opening balance", () => {
    const result = accountsTotal([acc("a", 10000, "2026-10-01"), acc("b", 500, "2026-10-10")], [expense(500, "2026-10-15", null), expense(100, "2026-10-05", null)], [income(40, "2026-10-12", null)], [], today);
    expect(result).toMatchObject({ status: "ready", total: 10000 + 500 - 500 + 40, ambiguous: 1, unassignedCounted: 2 });
  });
  it("ignores a linked transfer between accounts", () => {
    const transfers: AccountTransfer[] = [{ id: "t", fromAccountId: "bank", toAccountId: "card", amount: 3000, date: "2026-10-05", expenseId: "e", incomeId: "i" }];
    const expenses = [expense(3000, "2026-10-05", "bank", { id: "e", analysis: analysis("bank", "transfer") })];
    const incomes = [{ ...income(3000, "2026-10-05", "card"), id: "i", analysis: analysis("card", "transfer") }];
    expect(accountsTotal([acc("bank", 10000), acc("card", -3000)], expenses, incomes, transfers, today)).toMatchObject({ total: 7000 });
  });
  it("skips pending, cancelled and future entries and hidden accounts", () => {
    const expenses = [expense(50, "2026-10-05", "a", { status: "pending" }), expense(60, "2026-10-05", "a", { status: "cancelled" }), expense(70, "2026-10-25", "a")];
    const result = accountsTotal([acc("a", 1000), acc("old", 999, "2026-10-01", { archivedAt: "2026-10-02T00:00:00Z" })], expenses, [], [], today);
    expect(result).toMatchObject({ status: "ready", total: 1000, accounts: 1 });
  });
  it("rounds in whole satang", () => {
    expect(accountsTotal([acc("a", 0.1)], [], [income(0.2, "2026-10-05", "a")], [], today)).toMatchObject({ total: 0.3 });
  });
});

describe("accountsTotal with a bank statement", () => {
  const statementRow = (balance: number, date: string, accountId: string, rowKey: string, occurredAt?: string): Expense =>
    expense(10, date, accountId, { source: "import_scb", statementOrigin: { version: 1, bank: "SCB", date, description: "x", amount: 10, direction: "expense", balance, row_key: rowKey, ...(occurredAt ? { occurred_at: occurredAt } : {}) } });

  it("counts the bank at the balance of its newest statement row and the wallet from its opening balance", () => {
    const rows = [statementRow(900, "2026-10-05", "scb", "1:3"), statementRow(850, "2026-10-12", "scb", "1:9"), statementRow(870, "2026-10-12", "scb", "2:1")];
    const result = accountsTotal([acc("scb", null, "2026-10-01", { kind: "bank" }), acc("cash", 1500, "2026-10-01", { kind: "cash" })], rows, [], [], today);
    expect(result).toMatchObject({ status: "ready", total: 870 + 1500, latestStatementDate: "2026-10-12" });
  });

  it("breaks a same-day tie by the time, then by the row order in the PDF", () => {
    const rows = [statementRow(700, "2026-10-12", "scb", "1:1", "2026-10-12T08:00:00.000Z"), statementRow(650, "2026-10-12", "scb", "1:0", "2026-10-12T09:00:00.000Z")];
    expect(accountsTotal([acc("scb", null, "2026-10-01", { kind: "bank" })], rows, [], [], today)).toMatchObject({ status: "ready", total: 650 });
  });

  it("has no statement date when no balance comes from a statement", () => {
    expect(accountsTotal([acc("a", 100)], [], [], [], today)).toMatchObject({ status: "ready", latestStatementDate: null });
  });
});
