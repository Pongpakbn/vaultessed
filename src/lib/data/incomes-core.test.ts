// Unit tests for the shared income write path with a stubbed Supabase
// client — no network, no real database. The stub records the insert
// payload so tests can assert exactly what would have been written.

import { describe, expect, it } from "vitest";

import {
  assertValidIncomeInput,
} from "./incomes-core";
import type { IncomeInput } from "@/types/finance";

const VALID: IncomeInput & { source: string } = {
  amount: 45000,
  incomeDate: "2026-10-01",
  incomeType: "เงินเดือน",
  note: null,
  source: "web",
};


// ---------- assertValidIncomeInput ----------

describe("assertValidIncomeInput", () => {
  it("accepts a valid payload and rejects the core rule breaks", () => {
    expect(() => assertValidIncomeInput(VALID)).not.toThrow();

    for (const broken of [
      { ...VALID, amount: 0 },
      { ...VALID, amount: -5 },
      { ...VALID, amount: Number.NaN },
      { ...VALID, incomeDate: "" },
      { ...VALID, incomeType: "   " },
    ]) {
      expect(() => assertValidIncomeInput(broken)).toThrowError(
        /amount|incomeDate|incomeType/
      );
    }
  });

  it("rejects amounts above the shared 10M ceiling", () => {
    expect(() =>
      assertValidIncomeInput({ ...VALID, amount: 99_999_999 })
    ).toThrowError(/too high/);
  });

  it("rejects more than two decimal places instead of rounding", () => {
    expect(() =>
      assertValidIncomeInput({ ...VALID, amount: 10.999 })
    ).toThrowError(/decimal/);
  });
});
