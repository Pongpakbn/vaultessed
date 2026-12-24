import { describe, expect, it } from "vitest";
import { totalAcrossAccounts } from "@/hooks/use-account-total";

describe("totalAcrossAccounts", () => {
  const transfers = [{ id: "t", fromAccountId: "a", toAccountId: "b", amount: 500, date: "2026-11-03", expenseId: null, incomeId: null }];
  it("is hidden with no accounts or no opening balances", () => {
    expect(totalAcrossAccounts([], [], [], [])).toEqual({ status: "hidden" });
    expect(totalAcrossAccounts([{ id: "a", name: "SCB" }], [], [], [])).toEqual({ status: "hidden" });
  });
  it("asks for the missing opening balances instead of showing a partial total", () => {
    expect(totalAcrossAccounts([{ id: "a", name: "SCB", openingBalance: 100, openingBalanceDate: "2026-11-01" }, { id: "b", name: "เงินสด" }], [], [], [])).toEqual({ status: "partial", missing: 1 });
  });
  it("adds every account's balance; a transfer between own accounts does not change the total", () => {
    const accounts = [{ id: "a", name: "SCB", openingBalance: 1000, openingBalanceDate: "2026-11-01" }, { id: "b", name: "บัตร", openingBalance: -200, openingBalanceDate: "2026-11-01" }];
    expect(totalAcrossAccounts(accounts, [], [], transfers)).toEqual({ status: "ready", total: 800, accounts: 2, unassignedCounted: 0 });
  });
});
