import { describe, expect, it } from "vitest";

import { billDueState, billMatchesFilters, billSortValues, type BillFilterValues } from "./bill-filter";
import { sortRows } from "./table-sort";
import type { RecurringBill } from "@/types/finance";

const now = new Date("2026-11-07T12:00:00+07:00");
const bill = (overrides: Partial<RecurringBill> = {}): RecurringBill => ({ id: "bill", userId: "owner", name: "Netflix", amount: 419, frequency: "monthly", dueDay: 20, dueMonth: null, category: "บันเทิง", isActive: true, createdAt: "2026-11-01T00:00:00+07:00", ...overrides });
const matches = (row: RecurringBill, filters: Partial<BillFilterValues>) => billMatchesFilters(row, { search: "", name: "all", amount: "all", category: "all", due: "all", status: "all", ...filters }, now);

describe("billDueState", () => {
  it("separates overdue, due within three days and later", () => {
    expect(billDueState(bill({ dueDay: 5 }), now)).toBe("overdue");
    expect(billDueState(bill({ dueDay: 10 }), now)).toBe("soon");
    expect(billDueState(bill({ dueDay: 11 }), now)).toBe("later");
  });
  it("has no state for a paused bill", () => {
    expect(billDueState(bill({ dueDay: 5, isActive: false }), now)).toBeNull();
  });
});

describe("billMatchesFilters", () => {
  it("searches name, category, schedule and amount, ignoring case and outer spaces", () => {
    for (const search of [" netflix ", "entertainment", "day 20", "419"]) expect(matches(bill(), { search })).toBe(true);
    expect(matches(bill(), { search: "ค่าน้ำ" })).toBe(false);
  });
  it("needs every filter to match", () => {
    expect(matches(bill(), { category: "บันเทิง", due: "later", status: "active" })).toBe(true);
    expect(matches(bill({ amount: 419.5 }), { name: "Netflix", amount: "419.5" })).toBe(true);
    expect(matches(bill(), { name: "Net" })).toBe(false);
    expect(matches(bill(), { amount: "41" })).toBe(false);
    expect(matches(bill(), { category: "อาหาร" })).toBe(false);
    expect(matches(bill(), { category: "บันเทิง", due: "overdue" })).toBe(false);
    expect(matches(bill(), { status: "paused" })).toBe(false);
  });
});

describe("billSortValues", () => {
  const rows = [bill({ id: "paused", dueDay: 1, amount: 50, isActive: false }), bill({ id: "late", dueDay: 25, amount: 1200 }), bill({ id: "early", dueDay: 12, amount: 300 })];
  const ids = (column: "due" | "amount" | "status", direction: "asc" | "desc") => sortRows(rows, { column, direction }, billSortValues(now)).map(row => row.id);
  it("sorts by next due date with paused bills last", () => {
    expect(ids("due", "asc")).toEqual(["early", "late", "paused"]);
  });
  it("sorts amounts as numbers and tracked bills before paused ones", () => {
    expect(ids("amount", "desc")).toEqual(["late", "early", "paused"]);
    expect(ids("status", "asc")).toEqual(["late", "early", "paused"]);
  });
});
