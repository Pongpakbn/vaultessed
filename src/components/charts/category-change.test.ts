import { describe, expect, it } from "vitest";
import { categoryChange } from "@/components/charts/ExpenseByCategoryChart";
import { summarizeMonth } from "@/lib/data/dashboard-core";
import type { Expense } from "@/types/finance";

describe("categoryChange", () => {
  it("labels increases, decreases, new and unchanged categories", () => {
    expect(categoryChange({ category: "อาหาร", amount: 1200, previous: 1000 })).toEqual({ text: "+฿200.00 จากเดือนก่อน", tone: "up" });
    expect(categoryChange({ category: "อาหาร", amount: 800, previous: 1000 })).toEqual({ text: "−฿200.00 จากเดือนก่อน", tone: "down" });
    expect(categoryChange({ category: "ช้อปปิ้ง", amount: 500, previous: 0 })).toEqual({ text: "ใหม่เดือนนี้", tone: "same" });
    expect(categoryChange({ category: "สาธารณูปโภค", amount: 419, previous: 419 })).toEqual({ text: "เท่าเดือนก่อน", tone: "same" });
    expect(categoryChange({ category: "สาธารณูปโภค", amount: 419 })).toBeNull();
  });
});

describe("summarizeMonth previousCategoryExpense", () => {
  const row = (amount: number, expenseDate: string, category: string, status: Expense["status"] = "confirmed") =>
    ({ id: `${expenseDate}${category}${amount}`, userId: "u", amount, merchantName: null, expenseDate, category, paymentMethod: null, source: "web", status, note: null, createdAt: expenseDate }) as Expense;
  it("totals the previous month's confirmed expenses per category", () => {
    const summary = summarizeMonth([row(100, "2026-11-02", "อาหาร"), row(300, "2026-10-05", "อาหาร"), row(50, "2026-10-09", "เดินทาง"), row(999, "2026-10-09", "อาหาร", "pending")], [], "2026-11-01");
    expect(summary.previousCategoryExpense).toEqual([{ category: "อาหาร", total: 300 }, { category: "เดินทาง", total: 50 }]);
  });
});
