import { describe, expect, it } from "vitest";

import type { RecurringBill } from "@/types/finance";
import { nextDueDateISO, withBillPayment } from "./finance-calc";

const now = new Date("2026-03-02T12:00:00+07:00");
const bill = (over: Partial<RecurringBill> = {}): RecurringBill => ({ id: "b", userId: "u", name: "Bill", amount: 100, frequency: "monthly", dueDay: 31, dueMonth: null, category: "", isActive: true, createdAt: "2026-01-01T09:00:00+07:00", paidPeriods: [], ...over });

describe("withBillPayment", () => {
  it.each([
    ["monthly", 31, null, "2026-02-28", { from: "2026-02-01", to: "2026-02-28" }],
    ["weekly", 7, null, "2026-03-01", { from: "2026-02-23", to: "2026-03-01" }],
    ["yearly", 5, 2, "2026-02-05", { from: "2026-01-01", to: "2026-12-31" }],
  ] as const)("a %s payment settles its own period", (frequency, dueDay, dueMonth, dueDate, period) => {
    expect(withBillPayment(bill({ frequency, dueDay, dueMonth }), dueDate, 90).paidPeriods).toEqual([{ dueDate, ...period, amount: 90 }]);
  });
  it("moves on to the next unpaid occurrence, and keeps the newest paid date", () => {
    const february = withBillPayment(bill(), "2026-02-28", 100);
    expect(nextDueDateISO(february, now)).toBe("2026-01-31");
    const both = withBillPayment(february, "2026-01-31", 100);
    expect(both.lastPaidDueDate).toBe("2026-02-28");
    expect(nextDueDateISO(both, now)).toBe("2026-03-31");
  });
  it("without a payment list (demo data) only the paid-through date moves", () => {
    const paid = withBillPayment(bill({ paidPeriods: undefined }), "2026-01-31", 100);
    expect(paid.paidPeriods).toBeUndefined();
    expect(nextDueDateISO(paid, now)).toBe("2026-02-28");
  });
});
