import { describe, expect, it } from "vitest";
import { accountActivity } from "@/lib/account-activity";
import type { AccountTransfer, Expense, Income, TransactionAnalysis } from "@/types/finance";

const analysis = (accountId: string | null, kind: TransactionAnalysis["kind"] = "normal"): TransactionAnalysis => ({ category: null, kind, accountId, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null });
const expense = (amount: number, expenseDate: string, accountId: string | null, extra: Partial<Expense> = {}) => ({ id: `${amount}${expenseDate}`, userId: "u", amount, merchantName: null, expenseDate, category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: expenseDate, analysis: analysis(accountId), ...extra }) as Expense;
const income = (amount: number, incomeDate: string, accountId: string | null) => ({ id: `i${amount}`, userId: "u", amount, incomeDate, incomeType: "เงินเดือน", source: "", note: null, createdAt: incomeDate, analysis: analysis(accountId) }) as unknown as Income;

describe("accountActivity", () => {
  const accounts = [{ id: "a", name: "SCB" }, { id: "b", name: "เงินสด" }];
  const transfers: AccountTransfer[] = [{ id: "t", fromAccountId: "a", toAccountId: "b", amount: 500, date: "2026-11-03", expenseId: null, incomeId: null }];

  it("sums the month's money in, out and transfers per account", () => {
    const { rows, unassigned } = accountActivity(
      accounts,
      [expense(120.5, "2026-11-02", "a"), expense(80, "2026-11-04", "b"), expense(999, "2026-10-30", "a"), expense(50, "2026-11-05", null)],
      [income(30000, "2026-11-01", "a")],
      transfers,
      "2026-11-01",
    );
    expect(rows[0]).toMatchObject({ moneyIn: 30000, moneyOut: 120.5, transferOut: 500, net: 29379.5, entries: 3 });
    expect(rows[1]).toMatchObject({ moneyOut: 80, transferIn: 500, net: 420, entries: 2 });
    expect(unassigned).toBe(1);
  });

  it("ignores pending, cancelled and transfer-leg rows", () => {
    const { rows } = accountActivity(accounts, [
      expense(10, "2026-11-02", "a", { status: "pending" }),
      expense(20, "2026-11-02", "a", { status: "cancelled" }),
      expense(30, "2026-11-02", "a", { analysis: analysis("a", "transfer") }),
    ], [], [], "2026-11-01");
    expect(rows[0].moneyOut).toBe(0);
  });
});

import { accountBalance, accountsTotal, effectiveAccountBalance, sameDayUncounted } from "@/lib/account-activity";

describe("effectiveAccountBalance", () => {
  it("prefers the newest statement-printed balance over opening-balance math, respecting through", () => {
    const bank = { id: "a", name: "SCB", kind: "bank" as const };
    const rows = [
      expense(100, "2026-11-02", "a", { statementOrigin: { version: 1, bank: "SCB", date: "2026-11-02", description: "x", amount: 100, direction: "expense", balance: 12000, row_key: "1:1" } }),
      expense(200, "2026-11-05", "a", { statementOrigin: { version: 1, bank: "SCB", date: "2026-11-05", description: "y", amount: 200, direction: "expense", balance: 11800, row_key: "1:2" } }),
    ];
    expect(effectiveAccountBalance(bank, rows, [], [], "2026-11-10")).toBe(11800);
    expect(effectiveAccountBalance(bank, rows, [], [], "2026-11-03")).toBe(12000);
  });

  it("applies post-statement transfers and tagged entries on top of the statement anchor (no phantom money)", () => {
    const bank = { id: "a", name: "SCB", kind: "bank" as const };
    const cash = { id: "c", name: "เงินสด", kind: "cash" as const, openingBalance: 1000, openingBalanceDate: "2026-11-01" };
    const stmtRow = expense(200, "2026-11-05", "a", {
      statementOrigin: { version: 1, bank: "SCB", date: "2026-11-05", description: "y", amount: 200, direction: "expense", balance: 25000, row_key: "1:1" },
    });
    const postExpense = expense(500, "2026-11-06", "a");
    const atmWithdraw: AccountTransfer[] = [
      { id: "t1", fromAccountId: "a", toAccountId: "c", amount: 5000, date: "2026-11-06", expenseId: null, incomeId: null },
    ];
    // SCB: 25,000 - 500 (post-statement expense) - 5,000 (ATM out) = 19,500
    expect(effectiveAccountBalance(bank, [stmtRow, postExpense], [], atmWithdraw, "2026-11-10")).toBe(19500);
    // Cash: 1,000 + 5,000 = 6,000; Total = 25,500 (not 30,500 phantom money!)
    const total = accountsTotal([bank, cash], [stmtRow, postExpense], [], atmWithdraw, "2026-11-10");
    expect(total).toMatchObject({ status: "ready", total: 25500 });
  });

  it("excludes off-budget savings and investment accounts when excludeOffBudget is true", () => {
    const checking = { id: "a", name: "SCB", kind: "bank" as const, openingBalance: 10000, openingBalanceDate: "2026-11-01" };
    const emergency = { id: "s", name: "ฉุกเฉิน", kind: "savings" as never, openingBalance: 60000, openingBalanceDate: "2026-11-01" };
    const portfolio = { id: "v", name: "ลงทุน", kind: "investment" as never, openingBalance: 40000, openingBalanceDate: "2026-11-01" };
    expect(accountsTotal([checking, emergency, portfolio], [], [], [], "2026-11-10")).toMatchObject({ status: "ready", total: 110000, accounts: 3 });
    expect(accountsTotal([checking, emergency, portfolio], [], [], [], "2026-11-10", { excludeOffBudget: true })).toMatchObject({ status: "ready", total: 10000, accounts: 1 });
  });

  it("falls back to accountBalance when no statement balance exists", () => {
    const cash = { id: "c", name: "เงินสด", kind: "cash" as const, openingBalance: 1000, openingBalanceDate: "2026-10-31" };
    expect(effectiveAccountBalance(cash, [expense(250, "2026-11-02", "c")], [], [], "2026-11-10")).toBe(750);
  });
});

describe("accountBalance", () => {
  const transfers: AccountTransfer[] = [
    { id: "t1", fromAccountId: "a", toAccountId: "b", amount: 500, date: "2026-11-03", expenseId: null, incomeId: null },
    { id: "t0", fromAccountId: "b", toAccountId: "a", amount: 999, date: "2026-10-31", expenseId: null, incomeId: null },
  ];
  it("is null without an opening balance", () => {
    expect(accountBalance({ id: "a", name: "SCB" }, [], [], transfers)).toBeNull();
  });
  it("adds only rows dated after the opening day", () => {
    const account = { id: "a", name: "SCB", openingBalance: 1000, openingBalanceDate: "2026-10-31" };
    const balance = accountBalance(account,
      [expense(120.5, "2026-11-02", "a"), expense(70, "2026-10-31", "a"), expense(5, "2026-11-02", "a", { status: "pending" })],
      [income(3000, "2026-11-01", "a")],
      transfers);
    // 1000 + 3000 − 120.50 − 500 (t1); the 2026-10-31 expense and transfer are already in the opening balance.
    expect(balance).toBe(3379.5);
  });
  it("takes the entries in between back out for a day before the opening day", () => {
    const account = { id: "a", name: "SCB", openingBalance: 1000, openingBalanceDate: "2026-11-10" };
    const rows = [expense(100, "2026-11-05", "a"), expense(30, "2026-11-10", "a"), expense(500, "2026-11-15", "a")];
    // 1000 is the balance at the end of the 10th. Undoing the 1st to the 10th: + 100 + 30 (spent) + 500 (t1 out) − 200 (income).
    expect(accountBalance(account, rows, [income(200, "2026-11-06", "a")], transfers, "2026-11-01")).toBe(1430);
    expect(accountBalance(account, rows, [income(200, "2026-11-06", "a")], transfers, "2026-11-10")).toBe(1000);
  });
  it("can go negative (credit card)", () => {
    expect(accountBalance({ id: "b", name: "บัตร", openingBalance: -200, openingBalanceDate: "2026-11-01" }, [expense(80, "2026-11-04", "b")], [], [])).toBe(-280);
  });
});

describe("sameDayUncounted", () => {
  const account = { id: "a", name: "SCB", openingBalance: 1000, openingBalanceDate: "2026-11-01" };
  it("counts this account's confirmed rows and transfers dated on the opening day, which the balance leaves out", () => {
    const transfers: AccountTransfer[] = [{ id: "t", fromAccountId: "a", toAccountId: "b", amount: 5, date: "2026-11-01", expenseId: null, incomeId: null }];
    const count = sameDayUncounted(account,
      [expense(10, "2026-11-01", "a"), expense(20, "2026-11-01", "b"), expense(30, "2026-11-01", "a", { status: "pending" }), expense(40, "2026-11-02", "a")],
      [income(50, "2026-11-01", "a")], transfers);
    expect(count).toBe(3);
  });
  it("is 0 without an opening balance", () => {
    expect(sameDayUncounted({ id: "a", name: "SCB" }, [expense(10, "2026-11-01", "a")], [], [])).toBe(0);
  });
});
