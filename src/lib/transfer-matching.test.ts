import { describe, expect, it } from "vitest";
import { findTransferSuggestions, transferSuggestionCount, type TransferMatchInput } from "./transfer-matching";
import type { Expense, FinancialAccount, Income, TransactionAnalysis } from "@/types/finance";

const analysis = (accountId: string | null, kind: TransactionAnalysis["kind"] = "normal", extra: Partial<TransactionAnalysis> = {}): TransactionAnalysis => ({ category: null, kind, accountId, accountName: null, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null, ...extra });
const expense = (id: string, amount: number, date: string, account: string | null, extra: Partial<Expense> = {}): Expense => ({ id, userId: "u", amount, merchantName: null, expenseDate: date, category: "อื่น ๆ", paymentMethod: null, source: "import_scb", status: "confirmed", note: null, createdAt: "", analysis: analysis(account), ...extra });
const income = (id: string, amount: number, date: string, account: string | null, extra: Partial<Income> = {}): Income => ({ id, userId: "u", amount, incomeDate: date, incomeType: "อื่น ๆ", source: "import_scb", note: null, createdAt: "", analysis: analysis(account), ...extra });
const accounts: FinancialAccount[] = [{ id: "scb", name: "SCB", kind: "bank" }, { id: "kbank", name: "KBank", kind: "bank" }, { id: "card", name: "บัตร", kind: "credit_card" }];
const run = (patch: Partial<TransferMatchInput>) => findTransferSuggestions({ expenses: [], incomes: [], accounts, paidExpenseIds: new Set(), dismissals: [], today: "2026-10-20", windowStart: "2026-01-01", ...patch });

describe("findTransferSuggestions pairs", () => {
  it("pairs equal amounts in different accounts within 3 days and calls a lone match confident", () => {
    const result = run({ expenses: [expense("e", 5000, "2026-10-03", "scb")], incomes: [income("i", 5000, "2026-10-04", "kbank")] });
    expect(result.confident.map(p => [p.expense.id, p.income.id])).toEqual([["e", "i"]]);
    expect(result.ambiguous).toEqual([]);
  });
  it("does not pair the same account, other amounts, or entries more than 3 days apart", () => {
    const result = run({ expenses: [expense("e", 5000, "2026-10-03", "scb")], incomes: [income("same", 5000, "2026-10-03", "scb"), income("amount", 5000.01, "2026-10-03", "kbank"), income("late", 5000, "2026-10-07", "kbank")] });
    expect(transferSuggestionCount(result)).toBe(0);
  });
  it("marks competing candidates ambiguous, never confident", () => {
    const result = run({ expenses: [expense("e", 5000, "2026-10-03", "scb")], incomes: [income("i1", 5000, "2026-10-03", "kbank"), income("i2", 5000, "2026-10-04", "card")] });
    expect(result.confident).toEqual([]);
    expect(result.ambiguous).toHaveLength(2);
  });
  it("is ambiguous when two expenses compete for one income", () => {
    const result = run({ expenses: [expense("e1", 100, "2026-10-03", "scb"), expense("e2", 100, "2026-10-03", "card")], incomes: [income("i", 100, "2026-10-03", "kbank")] });
    expect(result.confident).toEqual([]);
    expect(result.ambiguous).toHaveLength(2);
  });
  it("skips entries without an account, already linked, pending, cancelled, bill or installment payments and refund originals", () => {
    const result = run({
      expenses: [
        expense("none", 10, "2026-10-03", null), expense("linked", 20, "2026-10-03", "scb", { analysis: analysis("scb", "transfer") }),
        expense("pending", 30, "2026-10-03", "scb", { status: "pending" }), expense("bill", 40, "2026-10-03", "scb"), expense("refunded", 50, "2026-10-03", "scb"),
      ],
      incomes: [10, 20, 30, 40, 50].map(a => income(`i${a}`, a, "2026-10-03", "kbank")).concat([income("refund", 99, "2026-10-04", "scb", { analysis: analysis("scb", "refund", { refundExpenseId: "refunded" }) })]),
      paidExpenseIds: new Set(["bill"]),
    });
    expect(transferSuggestionCount(result)).toBe(0);
  });
  it("ignores hidden accounts, dates outside the window and future dates", () => {
    const hidden = [...accounts, { id: "old", name: "old", kind: "bank" as const, archivedAt: "2026-01-01T00:00:00Z" }];
    const result = run({ accounts: hidden, windowStart: "2026-10-01", expenses: [expense("a", 1, "2026-10-03", "old"), expense("b", 2, "2026-09-30", "scb"), expense("c", 3, "2026-10-25", "scb")], incomes: [income("a", 1, "2026-10-03", "kbank"), income("b", 2, "2026-09-30", "kbank"), income("c", 3, "2026-10-25", "kbank")] });
    expect(transferSuggestionCount(result)).toBe(0);
  });
  it("does not suggest a rejected pair or a rejected leg again", () => {
    const input = { expenses: [expense("e", 5000, "2026-10-03", "scb")], incomes: [income("i", 5000, "2026-10-04", "kbank")] };
    expect(transferSuggestionCount(run({ ...input, dismissals: [{ expenseId: "e", incomeId: "i" }] }))).toBe(0);
    expect(transferSuggestionCount(run({ ...input, dismissals: [{ expenseId: "e", incomeId: null }] }))).toBe(0);
    expect(transferSuggestionCount(run({ ...input, dismissals: [{ expenseId: "other", incomeId: "x" }] }))).toBe(1);
  });
  it("matches amounts in whole satang", () => {
    const result = run({ expenses: [expense("e", 0.1 + 0.2, "2026-10-03", "scb")], incomes: [income("i", 0.3, "2026-10-03", "kbank")] });
    expect(result.confident).toHaveLength(1);
  });
  it("orders newest first", () => {
    const result = run({ expenses: [expense("old", 1, "2026-10-01", "scb"), expense("new", 2, "2026-10-09", "scb")], incomes: [income("o", 1, "2026-10-01", "kbank"), income("n", 2, "2026-10-09", "kbank")] });
    expect(result.confident.map(p => p.expense.id)).toEqual(["new", "old"]);
  });
});

describe("findTransferSuggestions single legs", () => {
  const hints = [{ kind: "card_payment" as const, direction: "expense" as const, pattern: /card payment/i }, { kind: "own_transfer" as const, direction: "income" as const, pattern: /own account/i }];
  it("suggests a lone leg only when its wording matches a hint, and finds the one card account", () => {
    const result = run({ hints, expenses: [expense("pay", 3000, "2026-10-03", "scb", { statementOrigin: { version: 1, bank: "SCB", date: "2026-10-03", description: "CARD   payment", amount: 3000, direction: "expense" } }), expense("plain", 3000, "2026-10-03", "scb", { merchantName: "ร้านค้า" })], incomes: [] });
    expect(result.singles).toHaveLength(1);
    expect(result.singles[0]).toMatchObject({ direction: "expense", hint: "card_payment", counterpartId: "card" });
  });
  it("does not choose a counterpart when there are several candidates", () => {
    const two = [...accounts, { id: "card2", name: "บัตร 2", kind: "credit_card" as const }];
    const result = run({ hints, accounts: two, expenses: [expense("pay", 3000, "2026-10-03", "scb", { note: "card payment" })] });
    expect(result.singles[0].counterpartId).toBeNull();
  });
  it("does not offer a leg that already has a pair", () => {
    const result = run({ hints, expenses: [expense("pay", 3000, "2026-10-03", "scb", { note: "card payment" })], incomes: [income("i", 3000, "2026-10-03", "card")] });
    expect(result.singles).toEqual([]);
    expect(result.confident).toHaveLength(1);
  });
  it("suggests nothing from wording while the hint list is empty", () => {
    expect(transferSuggestionCount(run({ expenses: [expense("pay", 3000, "2026-10-03", "scb", { note: "card payment" })] }))).toBe(0);
  });
  it("handles income single legs", () => {
    const result = run({ hints, incomes: [income("i", 700, "2026-10-03", "kbank", { note: "from OWN account" })] });
    expect(result.singles).toHaveLength(1);
    expect(result.singles[0]).toMatchObject({ direction: "income", hint: "own_transfer", counterpartId: null });
  });
});
