import { describe, expect, it } from "vitest";

import { billPaymentDueDate } from "./recurring-bills";

describe("billPaymentDueDate", () => {
  it("reads the paid occurrence from the payment note", () => {
    expect(billPaymentDueDate("จ่ายบิลประจำ งวด 2026-10-12")).toBe("2026-10-12");
  });

  it("is null for notes the pay function did not write", () => {
    expect(billPaymentDueDate("ค่าไฟเดือนนี้")).toBeNull();
    expect(billPaymentDueDate(null)).toBeNull();
  });
});
