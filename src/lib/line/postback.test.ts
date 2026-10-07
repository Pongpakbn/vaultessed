// Postback data round-trip tests — the LINE counterpart of the
// Discord button customId.

import { describe, expect, it } from "vitest";

import {
  buildBillPayPostbackData,
  buildPostbackData,
  parseBillPayPostbackData,
  parsePostbackData,
} from "./postback";

const EXPENSE_ID = "22222222-2222-2222-2222-222222222222";

describe("parseBillPayPostbackData", () => {
  const BILL_ID = "33333333-3333-3333-3333-333333333333";

  it("round-trips a bill and its due date", () => {
    const data = buildBillPayPostbackData(BILL_ID, "2026-10-12");
    expect(data.length).toBeLessThanOrEqual(300); // LINE postback limit
    expect(parseBillPayPostbackData(data)).toEqual({
      billId: BILL_ID,
      dueDate: "2026-10-12",
    });
  });

  it.each([
    "bill:pay:not-a-uuid:2026-10-12",
    `bill:pay:${BILL_ID}:2026-13-40`,
    `bill:pay:${BILL_ID}`,
    `bill:skip:${BILL_ID}:2026-10-12`,
    `expense:confirm:${BILL_ID}`,
    "",
  ])("rejects %j", (data) => {
    expect(parseBillPayPostbackData(data)).toBeNull();
  });
});

describe("parsePostbackData", () => {
  it("round-trips every action", () => {
    for (const action of ["confirm", "cancel", "edit"] as const) {
      const data = buildPostbackData(action, EXPENSE_ID);
      expect(parsePostbackData(data)).toEqual({
        action,
        expenseId: EXPENSE_ID,
      });
    }
  });

  it("rejects foreign prefixes, unknown actions, and malformed data", () => {
    expect(parsePostbackData(`other:confirm:${EXPENSE_ID}`)).toBeNull();
    expect(parsePostbackData("expense:delete:123")).toBeNull();
    expect(parsePostbackData("expense:confirm")).toBeNull();
    expect(parsePostbackData("expense:confirm:1:2")).toBeNull();
    expect(parsePostbackData(null)).toBeNull();
    expect(parsePostbackData(undefined)).toBeNull();
  });
});
