// Postback data round-trip tests — the LINE counterpart of the
// Discord button customId.

import { describe, expect, it } from "vitest";

import { buildPostbackData, parsePostbackData } from "./postback";

const EXPENSE_ID = "22222222-2222-2222-2222-222222222222";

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
