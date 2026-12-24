// Personal finance health metrics: Net Worth (Assets − Liabilities), Savings Rate %, and Emergency Fund Runway.
// Pure TypeScript (no React, no I/O) using satang integer math.

import { effectiveAccountBalance, unassignedEntries } from "@/lib/account-activity";
import { creditCardIds } from "@/lib/account-kinds";
import type { UnpaidInstallment } from "@/lib/installments";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";

export type NetWorthSummary = {
  /** liquidAssets + savingsAndInvestments */
  assets: number;
  /** Positive balances in bank, cash, e-wallet, and other spendable accounts (plus credit card overpayments). */
  liquidAssets: number;
  /** Balances in off-budget savings/emergency and investment accounts. */
  savingsAndInvestments: number;
  /** Owed balances on credit cards (positive magnitude). */
  creditCardDebt: number;
  /** Remaining unpaid installment terms on non-credit-card plans (e.g. SPayLater), avoiding double-counting with creditCardDebt. */
  otherInstallmentDebt: number;
  /** creditCardDebt + otherInstallmentDebt */
  liabilities: number;
  /** assets − liabilities */
  netWorth: number;
  /** Visible accounts with a known balance included in this summary. */
  accountCount: number;
  /** Entries without an account that are in liquidAssets, by the same rule as the total of all accounts. */
  unassignedCounted: number;
  /** Entries without an account left out, because they may already be in one of the balances. */
  unassignedNotCounted: number;
};

const toSatang = (value: number) => Math.round(value * 100);
const toBaht = (satang: number) => satang / 100;

/**
 * Separates Assets (Liquid Cash + Savings/Investments) from Liabilities (Credit Card Debt + Non-Card Installments)
 * to compute true Net Worth across all non-archived accounts.
 */
export function calculateNetWorth(
  accounts: FinancialAccount[],
  expenses: Expense[],
  incomes: Income[],
  transfers: AccountTransfer[],
  unpaidInstallments: UnpaidInstallment[],
  today: string,
): NetWorthSummary {
  const visible = accounts.filter(a => !a.archivedAt);
  const cardAccountIds = creditCardIds(visible);

  let liquidSatang = 0;
  let savingsSatang = 0;
  let cardDebtSatang = 0;
  let accountCount = 0;

  for (const account of visible) {
    const balance = effectiveAccountBalance(account, expenses, incomes, transfers, today);
    if (balance === null) continue;
    accountCount++;
    const satang = toSatang(balance);
    const kind = account.kind as string | undefined;

    if (kind === "credit_card") {
      if (satang < 0) cardDebtSatang += -satang;
      else liquidSatang += satang;
    } else if (kind === "savings" || kind === "investment") {
      savingsSatang += satang;
    } else {
      liquidSatang += satang;
    }
  }

  // Without this, net worth differs from the total of all accounts by every entry that has no account yet.
  const unassigned = unassignedEntries(visible, expenses, incomes, today);
  liquidSatang += toSatang(unassigned.net);

  let otherInstallmentSatang = 0;
  for (const term of unpaidInstallments) {
    if (term.accountId && cardAccountIds.has(term.accountId)) continue;
    otherInstallmentSatang += toSatang(term.amount);
  }

  const assetsSatang = liquidSatang + savingsSatang;
  const liabilitiesSatang = cardDebtSatang + otherInstallmentSatang;

  return {
    assets: toBaht(assetsSatang),
    liquidAssets: toBaht(liquidSatang),
    savingsAndInvestments: toBaht(savingsSatang),
    creditCardDebt: toBaht(cardDebtSatang),
    otherInstallmentDebt: toBaht(otherInstallmentSatang),
    liabilities: toBaht(liabilitiesSatang),
    netWorth: toBaht(assetsSatang - liabilitiesSatang),
    accountCount,
    unassignedCounted: unassigned.counted,
    unassignedNotCounted: unassigned.notCounted,
  };
}

/**
 * Savings Rate as a percentage of income, rounded to 1 decimal place (e.g. 24.5 for 24.5%).
 * Returns null when income <= 0.
 */
export function calculateSavingsRate(income: number, expense: number): number | null {
  if (!Number.isFinite(income) || !Number.isFinite(expense) || income <= 0) return null;
  const incomeSatang = toSatang(income);
  const expenseSatang = toSatang(expense);
  return Math.round(((incomeSatang - expenseSatang) / incomeSatang) * 1000) / 10;
}

/**
 * Emergency Fund Runway in months (savedAmount / avgMonthlyExpense), rounded to 1 decimal place.
 * Returns null when avgMonthlyExpense <= 0 or savedAmount < 0.
 */
export function calculateEmergencyRunway(savedAmount: number, avgMonthlyExpense: number): number | null {
  if (!Number.isFinite(savedAmount) || !Number.isFinite(avgMonthlyExpense) || savedAmount < 0 || avgMonthlyExpense <= 0) {
    return null;
  }
  return Math.round((savedAmount / avgMonthlyExpense) * 10) / 10;
}
