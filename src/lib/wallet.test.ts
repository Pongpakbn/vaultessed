import { describe, expect, it } from "vitest";
import { accountDetail, accountFeed, billsForAccount, cardAccentSlot, cardVariant, maskedNumber, plansForAccount, planProgress, walletCardSummary } from "./wallet";
import type { AccountTransfer, Expense, FinancialAccount, TransactionAnalysis } from "@/types/finance";

const analysis = (accountId: string): TransactionAnalysis => ({ category: null, kind: "normal", accountId, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null });
const spend = (amount: number, date: string, account: string): Expense => ({ id: `${account}${date}${amount}`, userId: "u", amount, merchantName: null, expenseDate: date, category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: "", analysis: analysis(account) });
const card: FinancialAccount = { id: "card", name: "Card", kind: "credit_card", numberLast4: "9012", openingBalance: 0, openingBalanceDate: "2026-01-01", statementDay: 20, dueDay: 5 };
const transfers: AccountTransfer[] = [{ id: "t", fromAccountId: "scb", toAccountId: "card", amount: 3000, date: "2026-10-22", expenseId: null, incomeId: null }];

describe("wallet cards", () => {
  it("shows a bank account as a debit card", () => {
    expect(["credit_card", "bank", "cash", "ewallet", "savings", "investment", "other", undefined].map(k => cardVariant(k as never))).toEqual(["credit", "debit", "cash", "ewallet", "other", "other", "other", "other"]);
  });
  it("masks the number and invents nothing when there is none", () => {
    expect(maskedNumber(card)).toBe("•••• 9012");
    expect(maskedNumber({ id: "c", name: "เงินสด" })).toBeNull();
  });
  it("prints a credit card's debt and cycle", () => {
    const summary = walletCardSummary(card, [spend(8000, "2026-09-10", "card")], [], transfers, "2026-10-25");
    expect(summary).toMatchObject({ variant: "credit", balance: -8000 + 3000, owed: 5000 });
    expect(summary.statement).toMatchObject({ status: "ready", outstanding: 5000, dueDate: "2026-11-05" });
  });
  it("shows no balance when no opening balance was set, and no cycle for a debit card", () => {
    expect(walletCardSummary({ id: "b", name: "B", kind: "bank" }, [], [], [], "2026-10-25")).toEqual({ variant: "debit", balance: null, owed: null, statement: null });
  });
  it("uses the latest statement-printed balance for a bank account without a manual opening balance", () => {
    const stmtRow: Expense = {
      ...spend(150, "2026-10-20", "b"),
      statementOrigin: { version: 1, bank: "SCB", date: "2026-10-20", description: "SCB", amount: 150, direction: "expense", balance: 18500, row_key: "1:1" },
    };
    expect(walletCardSummary({ id: "b", name: "B", kind: "bank" }, [stmtRow], [], [], "2026-10-25")).toEqual({ variant: "debit", balance: 18500, owed: null, statement: null });
  });
});

describe("per-account lists", () => {
  it("keeps bills paid from the account or paying the card", () => {
    const bills = [{ id: 1, accountId: "scb", cardAccountId: null }, { id: 2, accountId: null, cardAccountId: "card" }, { id: 3, accountId: "kbank", cardAccountId: null }, { id: 4 }];
    expect(billsForAccount(bills, "scb").map(b => b.id)).toEqual([1]);
    expect(billsForAccount(bills, "card").map(b => b.id)).toEqual([2]);
  });
  it("keeps installment plans paid with the account", () => {
    expect(plansForAccount([{ accountId: "card" }, { accountId: null }, {}], "card")).toHaveLength(1);
  });
});

describe("account detail", () => {
  it("lists the newest tagged entries and this month's top categories", () => {
    const rows = [spend(100, "2026-10-01", "scb"), spend(300, "2026-10-20", "scb"), spend(50, "2026-10-21", "other"), spend(200, "2026-09-30", "scb")];
    const detail = accountDetail("scb", rows, [], "2026-10-01", 2);
    expect(detail.recent.map(r => r.amount)).toEqual([300, 100]);
    expect(detail.topCategories).toEqual([{ category: "อาหาร", total: 400 }]);
    expect(detail.monthSpend).toBe(400);
    expect(detail.monthCount).toBe(2);
    expect(detail.lastActivity).toBe("2026-10-20");
  });
  it("is empty for an account with no entries", () => {
    expect(accountDetail("none", [], [], "2026-10-01")).toEqual({ recent: [], topCategories: [], monthSpend: 0, monthCount: 0, lastActivity: null, statementBalance: null });
  });
});

describe("account feed", () => {
  const name = (id: string) => id.toUpperCase();
  it("lists tagged entries and unlinked transfers newest first", () => {
    const feed = accountFeed("card", [spend(100, "2026-10-20", "card"), spend(50, "2026-10-21", "scb")], [], transfers, name);
    expect(feed.map(entry => [entry.date, entry.direction, entry.transfer])).toEqual([["2026-10-22", "in", true], ["2026-10-20", "out", false]]);
    expect(feed[0]).toMatchObject({ label: "Transfer from SCB", amount: 3000 });
  });
  it("does not list a transfer twice once its leg is a linked expense or income", () => {
    const linked: AccountTransfer[] = [{ ...transfers[0], incomeId: "income-1" }];
    expect(accountFeed("card", [], [], linked, name)).toEqual([]);
  });
  it("has nothing for an account with no activity", () => {
    expect(accountFeed("none", [spend(100, "2026-10-20", "card")], [], transfers, name)).toEqual([]);
  });
});

describe("cardAccentSlot", () => {
  it("gives consecutive distinct slots by index and wraps after six", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(i => cardAccentSlot("x", i))).toEqual([1, 2, 3, 4, 5, 6, 1, 2]);
  });
  it("falls back to a deterministic hash in 1..6 without a valid index", () => {
    expect(cardAccentSlot("scb")).toBe(cardAccentSlot("scb"));
    for (const id of ["", "a", "scb", "card-123", "ธนาคาร"]) for (const index of [undefined, -1, 1.5]) {
      const slot = cardAccentSlot(id, index);
      expect(slot).toBeGreaterThanOrEqual(1);
      expect(slot).toBeLessThanOrEqual(6);
    }
  });
});

describe("plan progress", () => {
  const plan = { id: "p", terms: [{ dueDate: "2026-10-05", amount: 800 }, { dueDate: "2026-11-05", amount: 500 }] };
  it("counts paid terms and finds the next unpaid one", () => {
    expect(planProgress(plan, [{ planId: "p", dueDate: "2026-10-05" }, { planId: "other", dueDate: "2026-11-05" }])).toEqual({ paid: 1, total: 2, next: { dueDate: "2026-11-05", amount: 500 } });
  });
  it("has no next term once everything is paid", () => {
    expect(planProgress(plan, plan.terms.map(term => ({ planId: "p", dueDate: term.dueDate }))).next).toBeNull();
  });
});

describe("latestStatementBalance", () => {
  const row = (date: string, key: string, balance: number | null) => ({ statementOrigin: { version: 1, bank: "SCB", date, description: "x", amount: 1, direction: "expense", balance, row_key: key } }) as never;
  it("takes the balance of the newest row, breaking ties by position in the file", async () => {
    const { latestStatementBalance } = await import("./wallet");
    expect(latestStatementBalance([row("2026-10-01", "1:0", 900), row("2026-10-03", "1:2", 700), row("2026-10-03", "1:5", 650), row("2026-10-02", "9:9", 1)])).toEqual({ amount: 650, date: "2026-10-03" });
    expect(latestStatementBalance([row("2026-10-01", "1:0", null)])).toBeNull();
    expect(latestStatementBalance([])).toBeNull();
  });
});
