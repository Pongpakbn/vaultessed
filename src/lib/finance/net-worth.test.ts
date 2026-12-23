import { describe, expect, it } from "vitest";
import { calculateEmergencyRunway, calculateNetWorth, calculateSavingsRate } from "@/lib/finance/net-worth";
import type { FinancialAccount } from "@/types/finance";

describe("calculateNetWorth", () => {
  it("separates liquid assets, savings/investments, credit card debt, and non-card installments without double-counting", () => {
    const accounts: FinancialAccount[] = [
      { id: "bank-1", name: "SCB", kind: "bank", openingBalance: 30000, openingBalanceDate: "2026-10-01" },
      { id: "cash-1", name: "เงินสด", kind: "cash", openingBalance: 2000, openingBalanceDate: "2026-10-01" },
      { id: "sav-1", name: "เงินฉุกเฉิน", kind: "savings" as never, openingBalance: 60000, openingBalanceDate: "2026-10-01" },
      { id: "inv-1", name: "กองทุน", kind: "investment" as never, openingBalance: 40000, openingBalanceDate: "2026-10-01" },
      { id: "card-1", name: "บัตรเครดิต", kind: "credit_card", openingBalance: -15000, openingBalanceDate: "2026-10-01" },
      { id: "arch-1", name: "เก่า", kind: "bank", openingBalance: 99999, openingBalanceDate: "2026-10-01", archivedAt: "2026-10-15T00:00:00Z" },
    ];
    const unpaid = [
      { planId: "p1", name: "iPhone 0%", dueDate: "2026-12-05", amount: 3000, accountId: "card-1" }, // skipped: already in card-1
      { planId: "p2", name: "SPayLater", dueDate: "2026-12-05", amount: 2500, accountId: null },
    ];
    const result = calculateNetWorth(accounts, [], [], [], unpaid, "2026-11-10");
    expect(result).toEqual({
      liquidAssets: 32000,
      savingsAndInvestments: 100000,
      assets: 132000,
      creditCardDebt: 15000,
      otherInstallmentDebt: 2500,
      liabilities: 17500,
      netWorth: 114500,
      accountCount: 5,
    });
  });
});

describe("calculateSavingsRate", () => {
  it("computes percentage rounded to 1 decimal place and returns null when income <= 0", () => {
    expect(calculateSavingsRate(50000, 32500)).toBe(35);
    expect(calculateSavingsRate(45000, 7110)).toBe(84.2);
    expect(calculateSavingsRate(10000, 12000)).toBe(-20);
    expect(calculateSavingsRate(0, 1000)).toBeNull();
  });
});

describe("calculateEmergencyRunway", () => {
  it("computes runway in months rounded to 1 decimal place and returns null for invalid inputs", () => {
    expect(calculateEmergencyRunway(90000, 15000)).toBe(6);
    expect(calculateEmergencyRunway(50000, 18000)).toBe(2.8);
    expect(calculateEmergencyRunway(50000, 0)).toBeNull();
    expect(calculateEmergencyRunway(-100, 10000)).toBeNull();
  });
});
