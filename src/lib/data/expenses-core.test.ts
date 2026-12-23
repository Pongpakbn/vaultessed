// Unit tests for the shared expense write path with a stubbed Supabase
// client — no network, no real database. Mirrors incomes-core.test.ts.

import { describe, expect, it } from "vitest";

import {
  assertValidExpenseInput,
} from "./expenses-core";
import type { ExpenseInput } from "@/types/finance";

const VALID: ExpenseInput = {
  amount: 185,
  merchantName: "7-Eleven",
  expenseDate: "2026-10-02",
  category: "อาหาร",
  paymentMethod: null,
  source: "discord_receipt",
  status: "pending",
  note: "สร้างจากสลิป รอการยืนยัน",
  aiConfidence: 0.92,
};

// ---------- assertValidExpenseInput ----------

describe("assertValidExpenseInput", () => {
  it("accepts a valid payload and rejects amount breaks", () => {
    expect(() => assertValidExpenseInput(VALID)).not.toThrow();
    for (const amount of [0, -5, Number.NaN]) {
      expect(() => assertValidExpenseInput({ ...VALID, amount })).toThrowError(
        /greater than 0/
      );
    }
  });

  it("rejects amounts above the shared 10M ceiling", () => {
    // One extra digit must not silently store ฿99M (measured gap).
    expect(() =>
      assertValidExpenseInput({ ...VALID, amount: 99_999_999 })
    ).toThrowError(/too high/);
  });

  it("rejects more than two decimal places instead of rounding", () => {
    expect(() =>
      assertValidExpenseInput({ ...VALID, amount: 10.999 })
    ).toThrowError(/decimal/);
    expect(() =>
      assertValidExpenseInput({ ...VALID, amount: 10.99 })
    ).not.toThrow();
  });

  it("caps merchant at 100 and note at 200 characters, like the chat side", () => {
    expect(() =>
      assertValidExpenseInput({ ...VALID, merchantName: "ก".repeat(100), note: "ข".repeat(200) })
    ).not.toThrow();
    expect(() =>
      assertValidExpenseInput({ ...VALID, merchantName: "ก".repeat(101) })
    ).toThrowError(/payee is too long/);
    expect(() =>
      assertValidExpenseInput({ ...VALID, note: "ข".repeat(201) })
    ).toThrowError(/note is too long/);
  });
});
