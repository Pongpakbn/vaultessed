// Unit tests for the pure finance snapshot logic. The rows come from the API in one transaction: that read (window,
// ownership, installments, settings) is covered on the real migrations in server/__tests__/dashboard.test.ts.

import { describe, expect, it } from "vitest";

import { historyStart, SNAPSHOT_HISTORY_MONTHS } from "@/domain/finance/snapshot";
import { summarizeMonth } from "./dashboard-core";
import type { Expense, Income } from "../../types/finance";

const USER_ID = "11111111-1111-1111-1111-111111111111";
const NOW = new Date("2026-10-03T03:00:00.000Z"); // 10:00 Bangkok

describe("historyStart", () => {
  it("reads 12 months back, or the month before an older selection", () => {
    expect(SNAPSHOT_HISTORY_MONTHS).toBe(12);
    expect(historyStart("2026-10-01", NOW, null)).toBe("2025-11-01");
    expect(historyStart("2025-11-01", NOW, null)).toBe("2024-12-01"); // the selected month ends its own 12-month window
    expect(historyStart("2025-03-01", NOW, null)).toBe("2024-04-01"); // an older month + 12 months is not cut at now's window
  });
  it("reaches back to the stated balance day and the oldest opening balance", () => {
    expect(historyStart("2026-10-01", NOW, { balanceAsOf: "2025-03-10T05:00:00.000Z" })).toBe("2025-03-10");
    expect(historyStart("2026-10-01", NOW, { balanceAsOf: "2026-09-01T05:00:00.000Z" }, "2024-12-31")).toBe("2024-12-31");
  });
});

describe("summarizeMonth", () => {
  const expense = (expenseDate: string, amount: number): Expense => ({
    id: expenseDate, userId: USER_ID, amount, merchantName: null, expenseDate,
    category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed",
    note: null, createdAt: `${expenseDate}T00:00:00.000Z`,
  });
  const income = (incomeDate: string, amount: number): Income => ({
    id: incomeDate, userId: USER_ID, amount, incomeDate, incomeType: "เงินเดือน",
    source: "web", note: null, createdAt: `${incomeDate}T00:00:00.000Z`,
  });

  it("compares January with December of the year before", () => {
    const summary = summarizeMonth(
      [expense("2025-12-31", 400), expense("2026-01-02", 100), expense("2026-01-20", 200)],
      [income("2025-12-25", 1000), income("2026-01-25", 1000)],
      "2026-01-01"
    );

    expect(summary.expenseFlow).toEqual({ entryCount: 2, previousTotal: 400, changeRatio: -0.25 });
    expect(summary.incomeFlow).toEqual({ entryCount: 1, previousTotal: 1000, changeRatio: 0 });
  });
});
