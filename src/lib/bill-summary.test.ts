import { describe, expect, it } from "vitest";
import { billMonthRangeLabels, sortBillsByUrgency, summarizeBills } from "./bill-summary";
import type { RecurringBill } from "@/types/finance";

const now = new Date("2026-11-07T12:00:00+07:00");
const bill = (overrides: Partial<RecurringBill> = {}): RecurringBill => ({ id: "bill", userId: "owner", name: "Bills", amount: 100, frequency: "monthly", dueDay: 10, dueMonth: null, category: "บิล", isActive: true, createdAt: "2026-10-01T00:00:00+07:00", ...overrides });

describe("bill page planning totals", () => {
  it("separates overdue from still-to-come occurrences without losing old unpaid bills", () => {
    expect(summarizeBills([bill({ createdAt: "2026-08-01T00:00:00+07:00" })], now)).toEqual({ averageMonthly: 100, overdue: 300, unpaidThisMonth: 100, paidThisMonth: 0 });
  });
  it("counts a bill past its due date this month as overdue, and only there", () => {
    const internet = bill({ amount: 590, dueDay: 15, createdAt: "2026-12-01T00:00:00+07:00" });
    const totals = summarizeBills([internet], new Date("2026-12-24T12:00:00+07:00"));
    expect(totals).toMatchObject({ overdue: 590, unpaidThisMonth: 0, paidThisMonth: 0 });
  });
  it("keeps a bill due today in still to pay, and moves it to overdue the next Bangkok day", () => {
    const dueToday = [bill({ createdAt: "2026-11-01T00:00:00+07:00" })];
    expect(summarizeBills(dueToday, new Date("2026-11-10T23:59:00+07:00"))).toMatchObject({ overdue: 0, unpaidThisMonth: 100 });
    expect(summarizeBills(dueToday, new Date("2026-11-11T00:01:00+07:00"))).toMatchObject({ overdue: 100, unpaidThisMonth: 0 });
  });
  it("splits one weekly bill between overdue, paid and still to pay without counting a date twice", () => {
    // Mondays in November 2026: 2, 9, 16, 23, 30. The 9th is paid, the 2nd was skipped.
    const weekly = bill({ frequency: "weekly", dueDay: 1, createdAt: "2026-11-01T00:00:00+07:00", lastPaidDueDate: "2026-11-09", paidPeriods: [{ dueDate: "2026-11-09", from: "2026-11-09", to: "2026-11-15", amount: 100 }] });
    expect(summarizeBills([weekly], new Date("2026-11-20T12:00:00+07:00"))).toMatchObject({ overdue: 200, paidThisMonth: 100, unpaidThisMonth: 200 });
  });
  it("excludes paid occurrences and paused bills, and counts a yearly bill only when due", () => {
    const totals = summarizeBills([
      bill({ lastPaidDueDate: "2026-10-10" }),
      bill({ id: "paused", amount: 9999, isActive: false }),
      bill({ id: "year", amount: 1200, frequency: "yearly", dueMonth: 12 }),
    ], now);
    expect(totals).toEqual({ averageMonthly: 200, overdue: 0, unpaidThisMonth: 100, paidThisMonth: 0 });
  });
  it("counts this month's dues up to the last paid one as paid, never dues from before the bill existed", () => {
    expect(summarizeBills([bill({ dueDay: 5, lastPaidDueDate: "2026-11-05" })], now).paidThisMonth).toBe(100);
    expect(summarizeBills([bill({ dueDay: 5, createdAt: "2026-11-06T00:00:00+07:00" })], now).paidThisMonth).toBe(0);
  });
  it("uses actual weekly occurrences rather than its average for this month", () => {
    const totals = summarizeBills([bill({ frequency: "weekly", dueDay: 1, createdAt: "2026-11-01T00:00:00+07:00" })], now);
    expect(totals.overdue + totals.unpaidThisMonth).toBe(500); // Five Mondays in November 2026.
    expect(totals.averageMonthly).toBe(433.33);
  });
  it("names the dates behind the month totals", () => {
    expect(billMonthRangeLabels(new Date("2026-12-24T12:00:00+07:00"))).toEqual({ unpaid: "24 Dec – 31 Dec 2026", paid: "1 Dec – 31 Dec 2026" });
    // 18:00 UTC on the 30th is already the 31st in Bangkok: one day left, so one date.
    expect(billMonthRangeLabels(new Date("2026-12-30T18:00:00Z"))).toEqual({ unpaid: "31 Dec 2026", paid: "1 Dec – 31 Dec 2026" });
  });
  it("sorts overdue before due-soon and future, with paused bills last, without changing the input", () => {
    const rows = [bill({ id: "future", dueDay: 20, createdAt: "2026-11-01T00:00:00+07:00" }), bill({ id: "paused", dueDay: 1, isActive: false }), bill({ id: "soon", lastPaidDueDate: "2026-10-10" }), bill({ id: "overdue", dueDay: 1 })];
    expect(sortBillsByUrgency(rows, now).map(row => row.id)).toEqual(["overdue", "soon", "future", "paused"]);
    expect(rows[0].id).toBe("future");
  });
});
