import { describe, expect, it } from "vitest";
import { calculateEmergencyRunway, calculateNetWorth, calculateSavingsRate } from "@/lib/finance/net-worth";
import { accountsTotal } from "@/lib/account-activity";
import type { Expense, FinancialAccount, Income } from "@/types/finance";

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
      unassignedCounted: 0,
      unassignedNotCounted: 0,
    });
  });
});

describe("net worth and the total of all accounts", () => {
  const today = "2026-11-10";
  const bank: FinancialAccount = { id: "bank", name: "Bank", kind: "bank", openingBalance: 30000, openingBalanceDate: "2026-10-01" };
  const card: FinancialAccount = { id: "card", name: "Card", kind: "credit_card", openingBalance: -3000, openingBalanceDate: "2026-10-10" };
  const expense = (amount: number, expenseDate: string, extra: Partial<Expense> = {}): Expense => ({ id: `${amount}${expenseDate}`, userId: "u", amount, merchantName: null, expenseDate, category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed", note: null, createdAt: "", ...extra });
  const income = (amount: number, incomeDate: string): Income => ({ id: `i${amount}`, userId: "u", amount, incomeDate, incomeType: "อื่น ๆ", source: "web", note: null, createdAt: "" });
  const expenses = [
    expense(500, "2026-10-15"), // after every opening balance: counted
    expense(70, "2026-10-05"), // between the two: may already be in the card's balance
    expense(80, "2026-09-05"), // before both
    expense(90, "2026-10-20", { status: "pending" }),
    expense(95, "2026-12-01"), // future
  ];
  const incomes = [income(40, "2026-10-12")];

  it("counts entries without an account by the same rule, so both pages agree", () => {
    const total = accountsTotal([bank, card], expenses, incomes, [], today);
    const result = calculateNetWorth([bank, card], expenses, incomes, [], [], today);
    expect(total).toMatchObject({ status: "ready", total: 27000 - 500 + 40 });
    expect(result.netWorth).toBe(26540);
    expect(result).toMatchObject({ liquidAssets: 29540, creditCardDebt: 3000, unassignedCounted: 2, unassignedNotCounted: 1 });
  });
  it("still takes off installments that are not on a card, which the total of accounts leaves out", () => {
    const unpaid = [{ planId: "p", name: "Pay later", dueDate: "2026-12-05", amount: 2500, accountId: null }];
    expect(calculateNetWorth([bank, card], expenses, incomes, [], unpaid, today).netWorth).toBe(26540 - 2500);
  });
  it("counts none of them while an account has no balance: they may belong to that one", () => {
    const unset: FinancialAccount = { id: "new", name: "New", kind: "bank", openingBalance: null, openingBalanceDate: null };
    expect(calculateNetWorth([bank, card, unset], expenses, incomes, [], [], today)).toMatchObject({ netWorth: 27000, accountCount: 2, unassignedCounted: 0, unassignedNotCounted: 3 });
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
