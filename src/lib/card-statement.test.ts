import { describe, expect, it } from "vitest";
import { cardBillCycle, cardDueRows, cardStatementDue, cardSetupHint, statementPayState } from "./card-statement";
import type { AccountTransfer, Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";

const analysis = (accountId: string): TransactionAnalysis => ({ category: null, kind: "normal", accountId, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null });
const spend = (id: string, amount: number, date: string): Expense => ({ id, userId: "u", amount, merchantName: null, expenseDate: date, category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: "", analysis: analysis("card") });
const card = (extra: Partial<FinancialAccount> = {}): FinancialAccount => ({ id: "card", name: "Card", kind: "credit_card", openingBalance: 0, openingBalanceDate: "2026-01-01", statementDay: 20, dueDay: 5, ...extra });
const pay = (date: string, amount: number): AccountTransfer => ({ id: `t${date}`, fromAccountId: "scb", toAccountId: "card", amount, date, expenseId: null, incomeId: null });
const noIncomes: Income[] = [];

describe("cardStatementDue", () => {
  it("works out the spec example: closing 20th owing 8,000, paid 3,000, due on the 5th of next month", () => {
    const result = cardStatementDue(card(), [spend("a", 5000, "2026-09-25"), spend("b", 3000, "2026-10-10")], noIncomes, [pay("2026-10-22", 3000)], "2026-10-25");
    expect(result).toEqual({ status: "ready", statementDate: "2026-10-20", dueDate: "2026-11-05", statementAmount: 8000, paid: 3000, outstanding: 5000 });
  });
  it("uses last month's closing date before this month's closing day", () => {
    const result = cardStatementDue(card(), [spend("a", 1000, "2026-09-10")], noIncomes, [], "2026-10-12");
    expect(result).toMatchObject({ status: "ready", statementDate: "2026-09-20", dueDate: "2026-10-05", statementAmount: 1000 });
  });
  it("counts a payment made before the closing date toward the balance, not as paid for the cycle", () => {
    const result = cardStatementDue(card(), [spend("a", 4000, "2026-10-01")], noIncomes, [pay("2026-10-15", 4000)], "2026-10-25");
    expect(result).toMatchObject({ statementAmount: 0, paid: 0, outstanding: 0 });
  });
  it("never goes below zero when paid more than the statement", () => {
    const result = cardStatementDue(card(), [spend("a", 1000, "2026-10-01")], noIncomes, [pay("2026-10-22", 1500)], "2026-10-25");
    expect(result).toMatchObject({ statementAmount: 1000, paid: 1500, outstanding: 0 });
  });
  it("puts a due day on or before the closing day in the next month", () => {
    const result = cardStatementDue(card({ statementDay: 10, dueDay: 28 }), [], noIncomes, [], "2026-10-12");
    expect(result).toMatchObject({ statementDate: "2026-10-10", dueDate: "2026-10-28" });
  });
  it("uses the last day of short months", () => {
    const result = cardStatementDue(card({ statementDay: 31, dueDay: 31 }), [], noIncomes, [], "2027-03-05");
    expect(result).toMatchObject({ statementDate: "2027-02-28", dueDate: "2027-03-31" });
  });
  it("asks for what is missing instead of guessing", () => {
    expect(cardStatementDue(card({ openingBalance: null, openingBalanceDate: null, statementDay: null }), [], noIncomes, [], "2026-10-12"))
      .toEqual({ status: "needs_setup", missing: ["opening_balance", "statement_day"] });
    expect(cardStatementDue(card({ openingBalanceDate: "2026-10-22" }), [], noIncomes, [], "2026-10-25"))
      .toEqual({ status: "needs_setup", missing: ["opening_after_statement"] });
  });
  it("describes what to set", () => {
    expect(cardSetupHint(["statement_day", "due_day"])).toBe("Set the card’s Statement day and Payment due day to see what you owe");
  });
});

describe("cardDueRows", () => {
  const spent = [spend("a", 8000, "2026-09-10")];
  it("lists a card with an outstanding amount and its due date", () => {
    expect(cardDueRows([card()], [], spent, noIncomes, [pay("2026-10-22", 3000)], "2026-10-25")).toEqual([{ id: "card", name: "Card", dueDate: "2026-11-05", amount: 5000, daysUntil: 11 }]);
  });
  it("leaves out a card that has its own bill, a settled card, an archived card and a card that needs setup", () => {
    expect(cardDueRows([card()], [{ cardAccountId: "card", isActive: true }], spent, noIncomes, [], "2026-10-25")).toEqual([]);
    expect(cardDueRows([card()], [], spent, noIncomes, [pay("2026-10-22", 8000)], "2026-10-25")).toEqual([]);
    expect(cardDueRows([card({ archivedAt: "2026-10-01T00:00:00Z" })], [], spent, noIncomes, [], "2026-10-25")).toEqual([]);
    expect(cardDueRows([card({ dueDay: null })], [], spent, noIncomes, [], "2026-10-25")).toEqual([]);
  });
  it("still lists the card when its bill is paused", () => {
    expect(cardDueRows([card()], [{ cardAccountId: "card", isActive: false }], spent, noIncomes, [], "2026-10-25")).toHaveLength(1);
  });
});

describe("statementPayState", () => {
  const ready = (statementAmount: number, paid: number, dueDate = "2026-11-05") => ({ status: "ready" as const, statementDate: "2026-10-20", dueDate, statementAmount, paid, outstanding: Math.max(0, statementAmount - paid) });
  it("is a brand bar with days left while the due date is far", () => {
    expect(statementPayState(ready(8000, 3000), "2026-10-25")).toEqual({ percent: 38, daysLeft: 11, tone: "brand", label: "Due in 11 days" });
  });
  it("warns within three days and on the due day itself", () => {
    expect(statementPayState(ready(8000, 0), "2026-11-02")).toMatchObject({ tone: "warning", daysLeft: 3 });
    expect(statementPayState(ready(8000, 0), "2026-11-05")).toMatchObject({ tone: "warning", label: "Due today" });
  });
  it("is danger once overdue, in words", () => {
    expect(statementPayState(ready(8000, 1000), "2026-11-08")).toMatchObject({ tone: "danger", daysLeft: -3, label: "3 days overdue" });
  });
  it("is success and full when paid in full, even past the due date", () => {
    expect(statementPayState(ready(8000, 8000), "2026-11-09")).toMatchObject({ percent: 100, tone: "success", label: "Fully paid" });
  });
  it("caps overpayment at 100 percent and draws no bar when nothing was owed", () => {
    expect(statementPayState(ready(1000, 5000), "2026-10-25")?.percent).toBe(100);
    expect(statementPayState(ready(0, 0), "2026-10-25")).toBeNull();
  });
});

describe("cardBillCycle", () => {
  it.each([
    ["closing in the month before the due date", "2026-11-05", 5, 20, "2026-09-20", "2026-10-20"],
    ["closing in the same month", "2026-10-25", 25, 10, "2026-09-10", "2026-10-10"],
    ["closing on the last day of short months", "2026-03-15", 15, 31, "2026-01-31", "2026-02-28"],
    ["no statement day, across a year", "2027-01-08", 8, undefined, "2026-12-08", "2027-01-08"],
  ])("%s", (_, dueDate, dueDay, statementDay, after, through) => {
    expect(cardBillCycle(dueDate, dueDay, statementDay)).toEqual({ after, through });
  });
});
