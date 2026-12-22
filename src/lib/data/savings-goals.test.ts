import { describe, expect, it } from "vitest";
import { validateGoal } from "@/lib/data/savings-goals";
import { isMissingColumn } from "@/lib/data/transaction-analysis";

describe("validateGoal", () => {
  const ok = { name: "  เที่ยวญี่ปุ่น ", targetAmount: 45000, savedAmount: 0, targetDate: null };
  it("trims the name and accepts a valid goal", () => {
    expect(validateGoal(ok).name).toBe("เที่ยวญี่ปุ่น");
  });
  it.each([
    [{ ...ok, name: " " }, "goal name"],
    [{ ...ok, targetAmount: 0 }, "target must be above 0"],
    [{ ...ok, targetAmount: 10.005 }, "decimal"],
    [{ ...ok, savedAmount: -1 }, "cannot be negative"],
    [{ ...ok, targetDate: "1/4/2027" }, "date"],
  ])("rejects %o", (input, message) => {
    expect(() => validateGoal(input)).toThrow(message);
  });
});

describe("isMissingColumn", () => {
  it("recognises a database that predates migration 037", () => {
    expect(isMissingColumn({ code: "42703", message: "column financial_accounts.opening_balance does not exist" })).toBe(true);
    expect(isMissingColumn({ code: "PGRST204" })).toBe(true);
    expect(isMissingColumn({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isMissingColumn(null)).toBe(false);
  });
});
