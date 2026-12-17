import { describe, expect, it } from "vitest";
import { cashWallets, defaultCashWalletId } from "./cash-account";
import type { FinancialAccount } from "@/types/finance";

const account = (id: string, kind: FinancialAccount["kind"], extra: Partial<FinancialAccount> = {}): FinancialAccount => ({ id, name: id, kind, ...extra });

describe("cash wallets", () => {
  it("hides bank accounts, cards and hidden wallets", () => {
    const list = [account("scb", "bank"), account("cash-1", "cash"), account("old", "cash", { archivedAt: "2026-01-01" }), account("card", "credit_card")];
    expect(cashWallets(list).map(a => a.id)).toEqual(["cash-1"]);
  });

  it("prefers the default wallet, else the first, else nothing", () => {
    expect(defaultCashWalletId([account("a", "cash"), account("b", "cash", { isDefault: true })])).toBe("b");
    expect(defaultCashWalletId([account("a", "cash"), account("b", "cash")])).toBe("a");
    expect(defaultCashWalletId([account("scb", "bank", { isDefault: true })])).toBe("");
  });
});
