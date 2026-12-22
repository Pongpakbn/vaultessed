import { describe, expect, it } from "vitest";

import { isSatangSafe, isoDateSchema } from "./common";
import { goalInputSchema, goalPatchSchema } from "./goals";

const ok = { name: "  เที่ยวญี่ปุ่น ", targetAmount: 45000, savedAmount: 0, targetDate: null };

describe("isSatangSafe", () => {
  it("accepts prices that are not exact in floating point", () => {
    for (const value of [19.99, 0.07, 1.15, 4.35, 1000.1, 0]) expect(isSatangSafe(value)).toBe(true);
  });
  it("rejects fractions of a satang and non-finite values", () => {
    for (const value of [10.005, 0.001, Number.NaN, Infinity]) expect(isSatangSafe(value)).toBe(false);
  });
});

describe("goalInputSchema", () => {
  it("trims the name and accepts 19.99", () => {
    const result = goalInputSchema.parse({ ...ok, targetAmount: 19.99, savedAmount: 0.07 });
    expect(result.name).toBe("เที่ยวญี่ปุ่น");
    expect(result.targetAmount).toBe(19.99);
  });
  it.each([
    [{ ...ok, name: " " }, "goal name"],
    [{ ...ok, targetAmount: 0 }, "target must be above 0"],
    [{ ...ok, targetAmount: -5 }, "target must be above 0"],
    [{ ...ok, targetAmount: 10.005 }, "decimal"],
    [{ ...ok, savedAmount: -1 }, "cannot be negative"],
    [{ ...ok, savedAmount: 100_000_001 }, "100,000,000"],
    [{ ...ok, targetDate: "1/4/2027" }, "date"],
    [{ ...ok, targetDate: "2027-02-31" }, "date"],
  ])("rejects %o", (input, message) => {
    const result = goalInputSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain(message);
  });
});

describe("goalPatchSchema", () => {
  it("allows a partial change and archiving", () => {
    expect(goalPatchSchema.parse({ isArchived: true })).toEqual({ isArchived: true });
    expect(goalPatchSchema.safeParse({ savedAmount: -1 }).success).toBe(false);
  });
});

describe("isoDateSchema", () => {
  it("accepts a real calendar day only", () => {
    expect(isoDateSchema.safeParse("2028-02-29").success).toBe(true);
    expect(isoDateSchema.safeParse("2027-02-29").success).toBe(false);
  });
});
