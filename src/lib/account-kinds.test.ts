import { describe, expect, it } from "vitest";
import { defaultAccount, hasStatementAccount, sortAccounts } from "./account-kinds";
import type { FinancialAccount } from "@/types/finance";

const acc = (name: string, extra: Partial<FinancialAccount> = {}): FinancialAccount => ({ id: name, name, ...extra });

describe("sortAccounts", () => {
  it("puts the default first, then groups by kind, then sorts by name", () => {
    const sorted = sortAccounts([
      acc("เงินสด", { kind: "cash" }), acc("บัตร KTC", { kind: "credit_card" }),
      acc("SCB", { kind: "bank" }), acc("กสิกร", { kind: "bank", isDefault: true }), acc("KBank", { kind: "bank" }),
    ]);
    expect(sorted.map(a => a.name)).toEqual(["กสิกร", "KBank", "SCB", "บัตร KTC", "เงินสด"]);
  });
  it("copes with accounts that predate kinds and does not mutate its input", () => {
    const input = [acc("B"), acc("A")];
    expect(sortAccounts(input).map(a => a.name)).toEqual(["A", "B"]);
    expect(input.map(a => a.name)).toEqual(["B", "A"]);
  });
});

describe("hasStatementAccount", () => {
  it("needs a bank account that is not hidden", () => {
    expect(hasStatementAccount([])).toBe(false);
    expect(hasStatementAccount([acc("A", { kind: "cash" }), acc("B", { kind: "credit_card" })])).toBe(false);
    expect(hasStatementAccount([acc("A", { kind: "bank", archivedAt: "2026-12-01T00:00:00Z" })])).toBe(false);
    expect(hasStatementAccount([acc("A", { kind: "cash" }), acc("B", { kind: "bank" })])).toBe(true);
    expect(hasStatementAccount([acc("A")])).toBe(true);
  });
});

describe("defaultAccount", () => {
  it("returns the default, or null when none or hidden", () => {
    expect(defaultAccount([acc("A"), acc("B", { isDefault: true })])?.name).toBe("B");
    expect(defaultAccount([acc("A")])).toBeNull();
    expect(defaultAccount([acc("A", { isDefault: true, archivedAt: "2026-12-01T00:00:00Z" })])).toBeNull();
  });
});
