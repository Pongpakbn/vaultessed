import { describe, expect, it } from "vitest";
import { validateGoal } from "@/lib/data/savings-goals";
import { isMissingColumn } from "@/lib/data/transaction-analysis";

describe("validateGoal", () => {
  const ok = { name: "  เที่ยวญี่ปุ่น ", targetAmount: 45000, savedAmount: 0, targetDate: null };
  it("trims the name and accepts a valid goal", () => {
    expect(validateGoal(ok).name).toBe("เที่ยวญี่ปุ่น");
  });
  it.each([
    [{ ...ok, name: " " }, "ชื่อเป้าหมาย"],
    [{ ...ok, targetAmount: 0 }, "เป้าหมายต้องมากกว่า 0"],
    [{ ...ok, targetAmount: 10.005 }, "ทศนิยม"],
    [{ ...ok, savedAmount: -1 }, "ไม่ติดลบ"],
    [{ ...ok, targetDate: "1/4/2027" }, "วันที่"],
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
