import { describe, expect, it } from "vitest";
import { accountOptionLabel, accountsMatchingStatement, creditCardIds, defaultAccount, hasStatementAccount, isOffBudgetKind, sortAccounts } from "./account-kinds";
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

describe("accountsMatchingStatement", () => {
  const scb = acc("SCB Savings", { kind: "bank", institution: "SCB", numberLast4: "1234" });
  it("needs the digits, the kind and, when named, the bank", () => {
    const statement = { last4: "1234", bank: "SCB", kind: "deposit" as const };
    expect(accountsMatchingStatement([scb], statement)).toEqual([scb]);
    expect(accountsMatchingStatement([scb], { ...statement, last4: null })).toEqual([]);
    expect(accountsMatchingStatement([scb], { ...statement, last4: "9999" })).toEqual([]);
    expect(accountsMatchingStatement([acc("บัตร", { kind: "credit_card", institution: "SCB", numberLast4: "1234" })], statement)).toEqual([]);
    expect(accountsMatchingStatement([acc("KBank", { kind: "bank", institution: "กสิกรไทย", numberLast4: "1234" })], statement)).toEqual([]);
  });
  it("accepts the Thai bank name, an unnamed bank and an account from before kinds existed", () => {
    const statement = { last4: "1234", bank: "SCB", kind: "deposit" as const };
    expect(accountsMatchingStatement([acc("ไทยพาณิชย์", { kind: "bank", institution: "ธนาคารไทยพาณิชย์", numberLast4: "1234" })], statement)).toHaveLength(1);
    expect(accountsMatchingStatement([acc("A", { numberLast4: "1234" })], statement)).toHaveLength(1);
    expect(accountsMatchingStatement([acc("A", { kind: "bank", numberLast4: "1234", archivedAt: "2026-12-01T00:00:00Z" })], statement)).toEqual([]);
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

describe("accountOptionLabel", () => {
  const base = { id: "a", name: "SCB Savings", numberLast4: "7426" } as Parameters<typeof accountOptionLabel>[0];
  it("adds the digits once, never twice", () => {
    expect(accountOptionLabel(base)).toBe("SCB Savings ••7426");
    expect(accountOptionLabel({ ...base, name: "SCB ••7426" })).toBe("SCB ••7426");
    expect(accountOptionLabel({ ...base, numberLast4: null })).toBe("SCB Savings");
  });
});

describe("isOffBudgetKind", () => {
  it("flags savings and investment accounts as off-budget", () => {
    expect(isOffBudgetKind("savings")).toBe(true);
    expect(isOffBudgetKind("investment")).toBe(true);
    expect(isOffBudgetKind("bank")).toBe(false);
    expect(isOffBudgetKind("credit_card")).toBe(false);
    expect(isOffBudgetKind("cash")).toBe(false);
    expect(isOffBudgetKind(undefined)).toBe(false);
  });
});

describe("creditCardIds", () => {
  it("holds only the credit cards", () => {
    expect([...creditCardIds([{ id: "bank", name: "SCB", kind: "bank" }, { id: "card", name: "Card", kind: "credit_card" }, { id: "old", name: "Old" }])]).toEqual(["card"]);
  });
});
