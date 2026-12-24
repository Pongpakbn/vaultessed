import { describe, expect, it } from "vitest";
import { calculateInstallments, installmentDates, unlinkPayment, unpaidInstallments, validateInstallmentTerms } from "./installments";
import { calculateSafeToSpend } from "./finance/safe-to-spend";

const terms = [{ dueDate: "2026-10-05", amount: 800 }, { dueDate: "2026-11-05", amount: 800 }, { dueDate: "2026-12-05", amount: 500 }, { dueDate: "2027-01-05", amount: 500 }];
const state = { plans: [{ id: "spay", name: "SPayLater", isActive: true, terms }], payments: [] };

describe("installment calculator", () => {
  it("matches the supplied Shopee schedule without changing its total", () => {
    const actual = calculateInstallments({ amount: 2326.3, count: 5, mode: "repaymentTotal", regularPayment: 466.38 });
    expect(actual).toEqual({ amounts: [466.38, 466.38, 466.38, 466.38, 460.78], total: 2326.3, interest: null });
    expect(calculateInstallments({ amount: 2326.3, count: 5, mode: "repaymentTotal" }).amounts).toEqual([465.26, 465.26, 465.26, 465.26, 465.26]);
    expect(Math.round(actual.total * 100) - 219300).toBe(13330); // Known principal 2,193 + supplied interest 133.30.
  });
  it("validates known payments and preserves the residual for larger or smaller last terms", () => {
    expect(calculateInstallments({ amount: 100, count: 3, mode: "repaymentTotal", regularPayment: 30 }).amounts).toEqual([30, 30, 40]);
    expect(calculateInstallments({ amount: 100, count: 1, mode: "repaymentTotal" }).amounts).toEqual([100]);
    for (const regularPayment of [0, -1, NaN, Infinity, 0.001, 50, 51]) expect(() => calculateInstallments({ amount: 100, count: 3, mode: "repaymentTotal", regularPayment })).toThrow();
    expect(() => calculateInstallments({ amount: 100, count: 3, mode: "principal", annualRate: 25, regularPayment: 30 })).toThrow();
  });
  it("divides a known repayment total without adding interest and preserves every satang", () => {
    expect(calculateInstallments({ amount: 100, count: 3, mode: "repaymentTotal", annualRate: 25 })).toEqual({ amounts: [33.33, 33.33, 33.34], total: 100, interest: null });
    expect(calculateInstallments({ amount: 6000, count: 6, mode: "principal", annualRate: 0 })).toEqual({ amounts: [1000, 1000, 1000, 1000, 1000, 1000], total: 6000, interest: 0 });
  });
  it("amortizes interest on the remaining principal, adjusting the final term", () => {
    const result = calculateInstallments({ amount: 1000, count: 2, mode: "principal", annualRate: 12 });
    expect(result).toEqual({ amounts: [507.51, 507.51], total: 1015.02, interest: 15.02 });
    expect(calculateInstallments({ amount: 1000, count: 3, mode: "principal", annualRate: 12 }).amounts).toEqual([340.02, 340.02, 340.03]);
    expect(calculateInstallments({ amount: 1000, count: 1, mode: "principal", annualRate: 12 }).amounts).toEqual([1010]);
  });
  it("requires an explicit valid rate and rejects invalid money or term counts", () => {
    for (const annualRate of [undefined, NaN, -1, Infinity, 101]) expect(() => calculateInstallments({ amount: 1000, count: 3, mode: "principal", annualRate })).toThrow();
    for (const amount of [0, -1, NaN, Infinity, 10_000_001, 0.001, 0.01]) expect(() => calculateInstallments({ amount, count: 3, mode: "repaymentTotal" })).toThrow();
    for (const count of [0, 121, 1.5, NaN]) expect(() => calculateInstallments({ amount: 100, count, mode: "repaymentTotal" })).toThrow();
  });
  it("keeps all generated terms positive and valid, including tiny totals and long schedules", () => {
    for (const amount of [1.2, 100, 99999.99]) for (const count of [1, 3, 120]) for (const annualRate of [0, 0.00001, 15, 25]) {
      const result = calculateInstallments({ amount, count, mode: "principal", annualRate });
      expect(result.amounts).toHaveLength(count);
      const dates = installmentDates("2026-11-30", count);
      expect(() => validateInstallmentTerms(result.amounts.map((amount, i) => ({ amount, dueDate: dates[i] })))).not.toThrow();
      expect(result.total).toBeGreaterThanOrEqual(amount);
      expect(result.interest).toBeCloseTo(result.total - amount, 2);
    }
  });
});
describe("finite variable installment schedules", () => {
  it("preserves monthly billing day through short months and ends at the requested count", () => {
    expect(installmentDates("2028-01-31", 3)).toEqual(["2028-01-31", "2028-02-29", "2028-03-31"]);
    expect(() => validateInstallmentTerms([{ dueDate: "2026-02-31", amount: 1 }])).toThrow();
    expect(() => installmentDates("2026-01-01", 0)).toThrow();
  });
  it("uses actual variable amounts, removes only the linked term and retains arrears", () => {
    const dues = unpaidInstallments({ ...state, payments: [{ id: "paid", planId: "spay", dueDate: "2026-11-05", expenseId: "expense" }] });
    expect(dues.map(term => term.amount)).toEqual([800, 500, 500]);
    const result = calculateSafeToSpend({ currentBalance: 5000, balanceAsOf: "2026-12-01T00:00:00+07:00", safetyBuffer: 0, plannedSavings: 0, incomeDay: null, nextIncomeDate: null, nextIncomeAmount: null, bills: [], expenses: [], incomes: [], now: new Date("2026-12-03T12:00:00+07:00"), installments: dues });
    expect(result.upcomingBills).toBe(1300); // October arrears + December, excludes paid November and future January.
    expect(result.overdueBills).toBe(800);
    expect(result.safeToSpend).toBe(3700);
  });
  it("finishes without inventing more monthly bills and never counts paused plans", () => {
    expect(unpaidInstallments({ plans: [{ ...state.plans[0], isActive: false }], payments: [] })).toEqual([]);
    expect(unpaidInstallments({ ...state, payments: terms.map((term, i) => ({ id: String(i), planId: "spay", dueDate: term.dueDate, expenseId: `expense-${i}` })) })).toEqual([]);
  });
  it("carries plan accountId onto each UnpaidInstallment term", () => {
    const dues = unpaidInstallments({
      plans: [{ id: "card-plan", name: "iPhone 0%", isActive: true, accountId: "acc-card-1", terms: [{ dueDate: "2026-12-05", amount: 3000 }] }],
      payments: [],
    });
    expect(dues[0].accountId).toBe("acc-card-1");
  });
});

describe("unlinking a payment in sample data", () => {
  const terms = [{ dueDate: "2026-10-05", amount: 340 }, { dueDate: "2026-11-05", amount: 333.33 }];
  const plans = [{ id: "a", name: "A", isActive: true, terms }, { id: "b", name: "B", isActive: true, terms }];
  const payment = { id: "p", planId: "a", dueDate: "2026-10-05", expenseId: "e" };
  it("puts the planned amount back on that installment only", () => {
    const next = unlinkPayment({ plans, payments: [{ ...payment, plannedAmount: 333.33 }] }, "p");
    expect(next.payments).toEqual([]);
    expect(next.plans.map(plan => plan.terms.map(term => term.amount))).toEqual([[333.33, 333.33], [340, 333.33]]);
  });
  it("keeps the current amount when the planned one is unknown", () => {
    expect(unlinkPayment({ plans, payments: [payment] }, "p").plans).toEqual(plans);
  });
});
