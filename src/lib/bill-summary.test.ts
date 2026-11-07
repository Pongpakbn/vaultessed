import { describe, expect, it } from "vitest";
import { sortBillsByUrgency, summarizeBills } from "./bill-summary";
import type { RecurringBill } from "@/types/finance";

const now = new Date("2026-11-07T12:00:00+07:00");
const bill = (overrides: Partial<RecurringBill> = {}): RecurringBill => ({ id: "bill", userId: "owner", name: "บิล", amount: 100, frequency: "monthly", dueDay: 10, dueMonth: null, category: "บิล", isActive: true, createdAt: "2026-10-01T00:00:00+07:00", ...overrides });

describe("bill page planning totals", () => {
  it("separates earlier arrears from current-month occurrences without losing old unpaid bills", () => {
    expect(summarizeBills([bill({ createdAt: "2026-08-01T00:00:00+07:00" })], now)).toEqual({ averageMonthly: 100, overdueBeforeMonth: 300, unpaidThisMonth: 100 });
  });
  it("excludes paid occurrences and paused bills, and counts a yearly bill only when due", () => {
    const totals = summarizeBills([
      bill({ lastPaidDueDate: "2026-10-10" }),
      bill({ id: "paused", amount: 9999, isActive: false }),
      bill({ id: "year", amount: 1200, frequency: "yearly", dueMonth: 12 }),
    ], now);
    expect(totals).toEqual({ averageMonthly: 200, overdueBeforeMonth: 0, unpaidThisMonth: 100 });
  });
  it("uses actual weekly occurrences rather than its average for this month", () => {
    const totals = summarizeBills([bill({ frequency: "weekly", dueDay: 1, createdAt: "2026-11-01T00:00:00+07:00" })], now);
    expect(totals.unpaidThisMonth).toBe(500); // Five Mondays in November 2026.
    expect(totals.averageMonthly).toBe(433.33);
  });
  it("sorts overdue before due-soon and future, with paused bills last, without changing the input", () => {
    const rows = [bill({ id: "future", dueDay: 20, createdAt: "2026-11-01T00:00:00+07:00" }), bill({ id: "paused", dueDay: 1, isActive: false }), bill({ id: "soon", lastPaidDueDate: "2026-10-10" }), bill({ id: "overdue", dueDay: 1 })];
    expect(sortBillsByUrgency(rows, now).map(row => row.id)).toEqual(["overdue", "soon", "future", "paused"]);
    expect(rows[0].id).toBe("future");
  });
});
