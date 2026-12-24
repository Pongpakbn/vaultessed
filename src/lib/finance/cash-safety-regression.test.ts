import { describe, expect, it } from "vitest";
import { calculateSafeToSpend, type SafeToSpendInput } from "./safe-to-spend";
import { analysisForNewEntry } from "../transaction-analysis";
import { nextDueDateISO } from "@/lib/finance-calc";

const now = new Date("2026-10-05T12:00:00+07:00");
const base: SafeToSpendInput = { currentBalance: 2000, balanceAsOf: "2026-10-01T00:00:00+07:00", safetyBuffer: 0, plannedSavings: 0, incomeDay: null, nextIncomeDate: "2026-10-15", nextIncomeAmount: 30000, bills: [], incomes: [], expenses: [], now };
describe("current cash and expected income", () => {
  it("keeps future salary out of available cash and separates the forecast", () => {
    const result = calculateSafeToSpend(base);
    expect(result.safeToSpend).toBe(2000);
    expect(result.projectedAfterIncome).toBe(32000);
    const future = calculateSafeToSpend({ ...base, incomes: [{ incomeDate: "2026-10-15", amount: 30000, incomeType: "เงินเดือน", createdAt: now.toISOString() }] });
    expect(future.liveBalance).toBe(2000);
    expect(future.expectedIncome).toBe(30000);
  });

  it("does not let refunds or other income, even large ones, complete payday", () => {
    const result = calculateSafeToSpend({ ...base, now: new Date("2026-10-15T12:00:00+07:00"), incomes: [
      { incomeDate: "2026-10-15", amount: 1, incomeType: "อื่น ๆ", createdAt: "2026-10-15T09:00:00+07:00" },
      { incomeDate: "2026-10-14", amount: 40000, incomeType: "ขายของ", createdAt: "2026-10-14T09:00:00+07:00" },
    ] });
    expect(result.expectedIncome).toBe(30000);
  });

  it("tracks partial salary without counting the received part twice in the forecast", () => {
    const result = calculateSafeToSpend({ ...base, now: new Date("2026-10-14T12:00:00+07:00"), incomes: [{ incomeDate: "2026-10-14", amount: 10000, incomeType: "เงินเดือน", createdAt: "2026-10-14T09:00:00+07:00" }] });
    expect(result.liveBalance).toBe(12000);
    expect(result.expectedIncome).toBe(20000);
    expect(result.projectedAfterIncome).toBe(32000);
  });

  it("reserves all unpaid overdue occurrences, including ones older than 30 days", () => {
    const bill = { amount: 500, dueDay: 2, isActive: true, frequency: "monthly" as const, createdAt: "2026-08-01T00:00:00Z" };
    const result = calculateSafeToSpend({ ...base, bills: [bill] });
    expect(result.upcomingBills).toBe(1500);
    expect(result.overdueBills).toBe(1500);
    expect(result.safeToSpend).toBe(500);
    expect(nextDueDateISO(bill, now)).toBe("2026-08-02");
    const paid = calculateSafeToSpend({ ...base, bills: [{ ...bill, lastPaidDueDate: "2026-09-02" }] });
    expect(paid.upcomingBills).toBe(500);
  });
});

describe("balance from accounts", () => {
  const fromAccounts = (liveBalance: number, unplaced = 0) => calculateSafeToSpend({ ...base, accountsBalance: { liveBalance, unplaced } });
  it("uses the account total as the live balance and ignores the typed balance and entries", () => {
    const result = calculateSafeToSpend({ ...base, currentBalance: 99999, accountsBalance: { liveBalance: 7000, unplaced: 0 },
      expenses: [{ amount: 500, status: "confirmed", expenseDate: "2026-10-03", createdAt: now.toISOString() }] });
    expect(result.liveBalance).toBe(7000);
    expect(result.spentSinceBalance).toBe(0);
    expect(result.balanceSource).toBe("accounts");
    expect(result.safeToSpend).toBe(7000);
  });
  it("still reserves bills, safety buffer and planned savings", () => {
    const bill = { amount: 500, dueDay: 8, isActive: true, frequency: "monthly" as const, createdAt: "2026-10-01T00:00:00Z" };
    const result = calculateSafeToSpend({ ...base, safetyBuffer: 1000, plannedSavings: 500, bills: [bill], accountsBalance: { liveBalance: 7000, unplaced: 0 } });
    expect(result.safeToSpend).toBe(7000 - 500 - 1000 - 500);
  });
  it("does not set aside a credit-card bill again, but keeps it in manual mode", () => {
    const cardBill = { amount: 8000, dueDay: 8, isActive: true, frequency: "monthly" as const, createdAt: "2026-10-01T00:00:00Z", cardAccountId: "card" };
    const other = { amount: 500, dueDay: 8, isActive: true, frequency: "monthly" as const, createdAt: "2026-10-01T00:00:00Z" };
    expect(calculateSafeToSpend({ ...base, bills: [cardBill, other], accountsBalance: { liveBalance: 7000, unplaced: 0 } }).safeToSpend).toBe(7000 - 500);
    expect(calculateSafeToSpend({ ...base, bills: [cardBill, other] }).upcomingBills).toBe(8500);
  });
  it("asks for a review, not a number, when entries could not be placed", () => {
    const result = fromAccounts(7000, 2);
    expect(result.balanceReviewCount).toBe(2);
    expect(result.status).toBe("caution");
  });
  it("keeps the manual result unchanged and tags it manual", () => {
    const result = calculateSafeToSpend(base);
    expect(result.balanceSource).toBe("manual");
    expect(result.liveBalance).toBe(2000);
  });
  it("can go negative with a credit card balance", () => {
    expect(fromAccounts(-300).status).toBe("at_risk");
  });
});

describe("credit-card bill with a typed balance", () => {
  const charge = (amount: number, accountId: string, expenseDate = "2026-10-03") => ({
    amount, status: "confirmed" as const, expenseDate, createdAt: `${expenseDate}T05:00:00Z`, analysis: analysisForNewEntry({ id: accountId, name: accountId }),
  });
  const cardBill = (amount: number, cardAccountId: string) => ({ amount, dueDay: 8, isActive: true, frequency: "monthly" as const, createdAt: "2026-10-01T00:00:00Z", cardAccountId });
  const typed = { ...base, currentBalance: 20230, cardStatementDays: new Map([["card", 5], ["other card", 5]]) };

  it("takes a card charge and the bill that covers it off only once", () => {
    const result = calculateSafeToSpend({ ...typed, expenses: [charge(2000, "card")], bills: [cardBill(2000, "card")] });
    expect(result.safeToSpend).toBe(18230);
  });
  it.each([
    ["more than the charges: the rest is older debt", 3000, 17230],
    ["less than the charges", 1500, 18230],
  ])("with a bill for %s", (_, billAmount, expected) => {
    expect(calculateSafeToSpend({ ...typed, expenses: [charge(2000, "card")], bills: [cardBill(billAmount, "card")] }).safeToSpend).toBe(expected);
  });
  it("stays the same once the payment is linked: the transfer into the card is not spending", () => {
    const transfer = { ...charge(2000, "bank", "2026-10-04") };
    const payment = { ...transfer, analysis: { ...transfer.analysis!, kind: "transfer" as const } };
    const result = calculateSafeToSpend({ ...typed, expenses: [charge(2000, "card"), payment], bills: [{ ...cardBill(2000, "card"), lastPaidDueDate: "2026-10-08" }] });
    expect(result.safeToSpend).toBe(18230);
  });
  it("matches charges to the bill of the same card only", () => {
    const expenses = [charge(2000, "card"), charge(700, "other card")];
    expect(calculateSafeToSpend({ ...typed, expenses, bills: [cardBill(2000, "card"), cardBill(1000, "other card")] }).safeToSpend).toBe(20230 - 2000 - 1000);
    expect(calculateSafeToSpend({ ...typed, expenses: [charge(2000, "card")], bills: [cardBill(1000, "other card")] }).safeToSpend).toBe(20230 - 2000 - 1000);
  });
  it("uses a charge for one bill only when a card has two", () => {
    expect(calculateSafeToSpend({ ...typed, expenses: [charge(2000, "card")], bills: [cardBill(2000, "card"), cardBill(500, "card")] }).safeToSpend).toBe(20230 - 2500);
  });
  it("sets the full bill aside when the charge came after its statement day", () => {
    const input = { ...typed, expenses: [charge(500, "card")], bills: [cardBill(2000, "card")] };
    expect(calculateSafeToSpend({ ...input, cardStatementDays: new Map([["card", 2]]) }).safeToSpend).toBe(20230 - 2500);
    expect(calculateSafeToSpend({ ...input, cardStatementDays: new Map([["card", 3]]) }).safeToSpend).toBe(20230 - 2000);
  });
  it("matches each unpaid month with its own charges", () => {
    const result = calculateSafeToSpend({ ...typed, now: new Date("2026-11-05T12:00:00+07:00"), nextIncomeDate: "2026-11-15",
      expenses: [charge(2000, "card"), charge(300, "card", "2026-10-20")], bills: [cardBill(2000, "card")] });
    expect(result.overdueBills).toBe(0);
    expect(result.upcomingBills).toBe(1700);
    expect(result.safeToSpend).toBe(20230 - 2300 - 1700);
  });
  it("still sets aside in full a bill that is not for a card, and debt from before the typed balance", () => {
    expect(calculateSafeToSpend({ ...typed, expenses: [charge(2000, "bank")], bills: [{ ...cardBill(2000, "card"), cardAccountId: null }] }).safeToSpend).toBe(16230);
    expect(calculateSafeToSpend({ ...typed, expenses: [charge(2000, "card", "2026-09-29")], bills: [cardBill(2000, "card")] }).safeToSpend).toBe(18230);
  });
  it("leaves the balance from accounts unchanged", () => {
    const result = calculateSafeToSpend({ ...typed, accountsBalance: { liveBalance: 18230, unplaced: 0 }, expenses: [charge(2000, "card")], bills: [cardBill(2000, "card")] });
    expect(result.safeToSpend).toBe(18230);
  });
});

describe("credit card without a statement day, with a typed balance", () => {
  const calculate = (chargeDate: string, extra: Partial<SafeToSpendInput> = {}) => calculateSafeToSpend({
    ...base, currentBalance: 20000, balanceAsOf: "2026-12-01T00:00:00+07:00", now: new Date("2026-12-20T12:00:00+07:00"), nextIncomeDate: null,
    expenses: [{ amount: 2000, status: "confirmed", expenseDate: chargeDate, createdAt: `${chargeDate}T05:00:00Z`, analysis: analysisForNewEntry({ id: "card", name: "card" }) }],
    bills: [{ amount: 2000, dueDay: 25, isActive: true, frequency: "monthly", createdAt: "2026-12-01T00:00:00Z", cardAccountId: "card" }],
    ...extra,
  });

  it("sets the full bill aside and names the card, because the charge may not be in the bill", () => {
    const result = calculate("2026-12-15");
    expect(result.safeToSpend).toBe(16000);
    expect(result.cardsNeedingStatementDay).toEqual(["card"]);
  });
  it("names no card when a statement day would not change the number", () => {
    const needing = (extra: Partial<SafeToSpendInput>) => calculate("2026-12-15", extra).cardsNeedingStatementDay;
    expect(needing({ cardStatementDays: new Map([["card", 10]]) })).toEqual([]);
    expect(needing({ expenses: [] })).toEqual([]);
    expect(needing({ bills: [] })).toEqual([]);
    expect(needing({ accountsBalance: { liveBalance: 18000, unplaced: 0 } })).toEqual([]);
    expect(calculate("2026-10-20", { balanceAsOf: "2026-10-01T00:00:00+07:00" }).cardsNeedingStatementDay).toEqual([]);
  });
});

describe("refund to a credit card with a typed balance", () => {
  const on = (accountId: string, kind: "normal" | "refund" = "normal") => ({ ...analysisForNewEntry({ id: accountId, name: accountId })!, kind });
  const refund = (amount: number, incomeDate = "2026-12-08", accountId = "card") => ({ amount, incomeDate, createdAt: `${incomeDate}T05:00:00Z`, analysis: on(accountId, "refund") });
  const spendable = (billAmount: number, incomes: SafeToSpendInput["incomes"]) => calculateSafeToSpend({
    ...base, currentBalance: 20000, balanceAsOf: "2026-12-01T00:00:00+07:00", now: new Date("2026-12-20T12:00:00+07:00"), nextIncomeDate: null,
    expenses: [{ amount: 2000, status: "confirmed", expenseDate: "2026-12-05", createdAt: "2026-12-05T05:00:00Z", analysis: on("card") }],
    incomes,
    bills: [{ amount: billAmount, dueDay: 25, isActive: true, frequency: "monthly", createdAt: "2026-12-01T00:00:00Z", cardAccountId: "card" }],
    cardStatementDays: new Map([["card", 10]]),
  }).safeToSpend;

  it("does not let a refunded charge cover older debt in the bill", () => {
    expect(spendable(2000, [refund(500)])).toBe(18000);
  });
  it("takes off only the net charge when there is no older debt", () => {
    expect(spendable(1500, [refund(500)])).toBe(18500);
  });
  it("sets aside the part of a refund above the charges too: it lowered the card's debt, it is not cash", () => {
    expect(spendable(2000, [refund(2500)])).toBe(18000);
  });
  it("leaves out refunds from another cycle, another card or before the typed balance", () => {
    expect(spendable(2000, [refund(500, "2026-12-12")])).toBe(18500);
    expect(spendable(2000, [refund(500, "2026-12-08", "other card")])).toBe(18500);
    expect(spendable(2000, [refund(500, "2026-11-30")])).toBe(18000);
  });
});

describe("two bills for one credit card in the same cycle, one already paid", () => {
  const card = analysisForNewEntry({ id: "card", name: "card" })!;
  const charge = (amount: number) => ({ amount, status: "confirmed" as const, expenseDate: "2026-12-05", createdAt: "2026-12-05T05:00:00Z", analysis: card });
  const cardBill = (amount: number, over: Partial<SafeToSpendInput["bills"][number]> = {}) => ({ amount, dueDay: 25, isActive: true, frequency: "monthly" as const, createdAt: "2026-12-01T00:00:00Z", cardAccountId: "card", ...over });
  const paid = (amount: number, dueDate = "2026-12-25") => ({ lastPaidDueDate: dueDate, settledThrough: null, paidPeriods: [{ dueDate, from: `${dueDate.slice(0, 7)}-01`, to: `${dueDate.slice(0, 7)}-28`, amount }] });
  const spendable = (bills: SafeToSpendInput["bills"], over: Partial<SafeToSpendInput> = {}) => calculateSafeToSpend({
    ...base, currentBalance: 20000, balanceAsOf: "2026-12-01T00:00:00+07:00", now: new Date("2026-12-20T12:00:00+07:00"), nextIncomeDate: null,
    expenses: [charge(2000)], bills, cardStatementDays: new Map([["card", 10]]), ...over,
  }).safeToSpend;

  it("uses the charges for the paid bill first, whatever the order", () => {
    const bills = [cardBill(2000, paid(2000)), cardBill(500)];
    expect(spendable(bills)).toBe(17500);
    expect(spendable([...bills].reverse())).toBe(17500);
  });
  it("gives the same number without a payment list (before migration 053)", () => {
    expect(spendable([cardBill(2000, { lastPaidDueDate: "2026-12-25" }), cardBill(500)])).toBe(17500);
  });
  it("uses what was actually paid, not the bill's estimate", () => {
    expect(spendable([cardBill(1500, paid(2000)), cardBill(500)])).toBe(17500);
    expect(spendable([cardBill(2000, paid(1800)), cardBill(500)])).toBe(17700);
  });
  it("still counts a paid bill that was paused afterwards", () => {
    expect(spendable([cardBill(2000, { ...paid(2000), isActive: false }), cardBill(500)])).toBe(17500);
  });
  it("leaves the charges alone when the payment was for another cycle or another card", () => {
    expect(spendable([cardBill(2000, { ...paid(2000, "2026-11-25"), createdAt: "2027-01-01T00:00:00Z" }), cardBill(500)])).toBe(18000);
    expect(spendable([cardBill(2000, { ...paid(2000), cardAccountId: "other" }), cardBill(500)], { cardStatementDays: new Map([["card", 10], ["other", 10]]) })).toBe(18000);
  });
  it("keeps setting aside a refund above the charges", () => {
    const refund = { amount: 2500, incomeDate: "2026-12-08", createdAt: "2026-12-08T05:00:00Z", analysis: { ...card, kind: "refund" as const } };
    // 20,000 - 2,000 + 2,500 = 20,500, less the 500 above the charges and the 500 bill.
    expect(spendable([cardBill(2000, paid(2000)), cardBill(500)], { incomes: [refund] })).toBe(19500);
  });
});
