import { describe, expect, it } from "vitest";
import { categoryChange, categorySlices } from "@/components/charts/ExpenseByCategoryChart";
import { summarizeMonth } from "@/lib/data/dashboard-core";
import type { Expense } from "@/types/finance";

describe("categoryChange", () => {
  it("labels increases, decreases, new and unchanged categories", () => {
    expect(categoryChange({ category: "อาหาร", amount: 1200, previous: 1000 })).toEqual({ text: "+฿200.00 vs last month", tone: "up" });
    expect(categoryChange({ category: "อาหาร", amount: 800, previous: 1000 })).toEqual({ text: "−฿200.00 vs last month", tone: "down" });
    expect(categoryChange({ category: "ช้อปปิ้ง", amount: 500, previous: 0 })).toEqual({ text: "New this month", tone: "same" });
    expect(categoryChange({ category: "สาธารณูปโภค", amount: 419, previous: 419 })).toEqual({ text: "Same as last month", tone: "same" });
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

describe("categorySlices", () => {
  it("sorts biggest first and shares add up to 100", () => {
    const slices = categorySlices([{ category: "เดินทาง", amount: 300 }, { category: "อาหาร", amount: 700 }]);
    expect(slices.map(slice => slice.category)).toEqual(["อาหาร", "เดินทาง"]);
    expect(slices.map(slice => slice.percent)).toEqual([70, 30]);
  });
  it("leaves net refunds out of the donut", () => {
    const slices = categorySlices([{ category: "อาหาร", amount: 500 }, { category: "ช้อปปิ้ง", amount: -50 }]);
    expect(slices).toEqual([{ category: "อาหาร", amount: 500, percent: 100, merged: 0 }]);
  });
  it("merges everything past six hues into one remaining slice", () => {
    const data = Array.from({ length: 8 }, (_, index) => ({ category: `หมวด ${index}`, amount: 800 - index * 100 }));
    const slices = categorySlices(data);
    expect(slices).toHaveLength(6);
    expect(slices[5]).toMatchObject({ category: "Other categories", merged: 3, amount: 300 + 200 + 100 });
  });
  it("has no slices when nothing is spent", () => {
    expect(categorySlices([])).toEqual([]);
  });
});
