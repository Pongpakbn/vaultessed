import { describe, expect, it } from "vitest";

import { findLikelyDuplicates } from "./entry-duplicates";
import type { Expense } from "@/types/finance";

const row = (over: Partial<Expense>) => ({ id: "a", amount: 120, expenseDate: "2026-12-10", status: "confirmed", ...over }) as Expense;

describe("findLikelyDuplicates", () => {
  it("finds the same date and amount", () => expect(findLikelyDuplicates([row({})], { amount: 120, expenseDate: "2026-12-10" })).toHaveLength(1));
  it("ignores another day or amount", () => {
    expect(findLikelyDuplicates([row({})], { amount: 120, expenseDate: "2026-12-11" })).toEqual([]);
    expect(findLikelyDuplicates([row({})], { amount: 121, expenseDate: "2026-12-10" })).toEqual([]);
  });
  it("ignores cancelled rows and the row being edited", () => {
    expect(findLikelyDuplicates([row({ status: "cancelled" })], { amount: 120, expenseDate: "2026-12-10" })).toEqual([]);
    expect(findLikelyDuplicates([row({})], { amount: 120, expenseDate: "2026-12-10" }, "a")).toEqual([]);
  });
  it("matches amounts by satang, not by floating point", () => expect(findLikelyDuplicates([row({ amount: 0.1 + 0.2 })], { amount: 0.3, expenseDate: "2026-12-10" })).toHaveLength(1));
  it("says nothing for an empty or invalid amount", () => expect(findLikelyDuplicates([row({})], { amount: Number.NaN, expenseDate: "2026-12-10" })).toEqual([]));
});
