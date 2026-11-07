import { describe, expect, it } from "vitest";
import { budgetsAtRisk, paymentTotal, planPayments } from "./planning";
import type { RecurringBill } from "@/types/finance";

const now = new Date("2026-11-07T12:00:00+07:00");
const empty = { plans: [], payments: [] };
const bill = (overrides: Partial<RecurringBill> = {}): RecurringBill => ({ id: "bill", userId: "owner", name: "บิล", amount: 100, frequency: "monthly", dueDay: 10, dueMonth: null, category: "บิล", isActive: true, createdAt: "2026-08-01T00:00:00+07:00", ...overrides });

describe("actionable financial planning", () => {
  it("counts every old unpaid occurrence and separates the next 14 days", () => {
    const plan = planPayments([bill()], empty, now);
    expect(paymentTotal(plan.overdue)).toBe(300);
    expect(paymentTotal(plan.soon)).toBe(100);
    expect(plan.bills.map(row => row.dueDate)).toEqual(["2026-08-10", "2026-09-10", "2026-10-10", "2026-11-10"]);
  });
  it("excludes paid and paused bills and keeps a distant next bill visible", () => {
    const plan = planPayments([bill({ lastPaidDueDate: "2026-11-10" }), bill({ id: "paused", isActive: false })], empty, now);
    expect(plan.bills.map(row => row.dueDate)).toEqual(["2026-12-10"]);
    expect(plan.overdue).toHaveLength(0);
    expect(plan.soon).toHaveLength(0);
  });
  it("counts today and day 14 inclusively, and preserves later installment terms", () => {
    const plan = planPayments([], { plans: [{ id: "p", name: "ผ่อน", isActive: true, terms: [{ dueDate: "2026-11-06", amount: 10 }, { dueDate: "2026-11-07", amount: 20 }, { dueDate: "2026-11-21", amount: 30 }, { dueDate: "2026-11-22", amount: 40 }] }], payments: [] }, now);
    expect(paymentTotal(plan.overdue)).toBe(10);
    expect(paymentTotal(plan.soon)).toBe(50);
    expect(plan.installments).toHaveLength(4);
  });
  it("excludes paid installments and paused plans", () => {
    const terms = [{ dueDate: "2026-11-01", amount: 50 }];
    const plan = planPayments([], { plans: [{ id: "p", name: "p", isActive: true, terms }, { id: "off", name: "off", isActive: false, terms }], payments: [{ id: "paid", planId: "p", dueDate: terms[0].dueDate, expenseId: "e" }] }, now);
    expect(plan.installments).toEqual([]);
  });
  it("uses Bangkok today even before UTC midnight", () => {
    expect(planPayments([], empty, new Date("2026-11-06T18:00:00Z")).today).toBe("2026-11-07");
  });
  it("counts weekly occurrences and clamps monthly dates to month end", () => {
    const weekly = planPayments([bill({ frequency: "weekly", dueDay: 1, createdAt: "2026-11-01T00:00:00+07:00" })], empty, now);
    expect(weekly.bills.map(row => row.dueDate)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
    const feb = planPayments([bill({ dueDay: 31, createdAt: "2026-02-01T00:00:00+07:00" })], empty, new Date("2026-02-20T12:00:00+07:00"));
    expect(feb.bills[0].dueDate).toBe("2026-02-28");
  });
  it("sorts risk budgets by true usage and keeps the 80 and 100 percent boundaries", () => {
    const rows = [79.99, 80, 100, 120].map((percentageUsed, i) => ({ category: String(i), percentageUsed, budgetAmount: 100, spentAmount: percentageUsed, remainingAmount: 100 - percentageUsed }));
    expect(budgetsAtRisk(rows).map(row => row.percentageUsed)).toEqual([120, 100, 80]);
    expect(rows[0].percentageUsed).toBe(79.99);
  });
  it("adds financial amounts in cents", () => {
    expect(paymentTotal([{ id: "a", name: "a", dueDate: "2026-11-07", amount: 0.1 }, { id: "b", name: "b", dueDate: "2026-11-07", amount: 0.2 }])).toBe(0.3);
  });
});
