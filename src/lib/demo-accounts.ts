import { todayInBangkok } from "@/lib/dates";
import type { AccountDetails, AccountTransfer, FinancialAccount, TransactionAnalysis } from "@/types/finance";

// Sample-mode accounts and transfers (no Supabase). Module-level like the demo ledger: shared by the
// Accounts page and the home total, survives client navigation, resets on reload.

function lastDayOfPreviousMonth() {
  const [y, m] = todayInBangkok().split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
}

let accounts: FinancialAccount[] = [
  { id: "acc-demo-1", name: "SCB Savings", isDefault: true, kind: "bank", institution: "SCB", numberLast4: "4821", openingBalance: 25_000, openingBalanceDate: lastDayOfPreviousMonth() },
  { id: "acc-demo-2", name: "KBank Salary", kind: "bank", institution: "KBank", numberLast4: null, openingBalance: 12_000, openingBalanceDate: lastDayOfPreviousMonth() },
  { id: "acc-demo-3", name: "Cash", kind: "cash", institution: null, numberLast4: null, openingBalance: 1_500, openingBalanceDate: lastDayOfPreviousMonth() },
  { id: "acc-demo-4", name: "Credit card", kind: "credit_card", institution: "SCB", numberLast4: "9012", openingBalance: 0, openingBalanceDate: lastDayOfPreviousMonth() },
];
let transfers: AccountTransfer[] = [
  { id: "trf-demo-1", fromAccountId: "acc-demo-2", toAccountId: "acc-demo-1", amount: 10_000, date: todayInBangkok().slice(0, 8) + "01", expenseId: null, incomeId: null },
];

export const getDemoAccounts = () => accounts;
export const getDemoTransfers = () => transfers;
export function addDemoAccount(details: AccountDetails) {
  if (accounts.some(a => a.name === details.name)) throw new Error("An account with this name already exists");
  accounts = [...accounts, { id: `acc-demo-${crypto.randomUUID().slice(0, 8)}`, ...details, archivedAt: null, isDefault: !accounts.some(a => a.isDefault && !a.archivedAt) }];
}
export function updateDemoAccount(id: string, details: AccountDetails) {
  if (accounts.some(a => a.id !== id && a.name === details.name)) throw new Error("An account with this name already exists");
  accounts = accounts.map(a => a.id === id ? { ...a, ...details } : a);
}
export function setDemoDefaultAccount(id: string) {
  accounts = accounts.map(a => ({ ...a, isDefault: a.id === id && !a.archivedAt }));
}
export function removeDemoAccount(id: string): "deleted" | "archived" {
  if (transfers.some(t => t.fromAccountId === id || t.toAccountId === id)) {
    accounts = accounts.map(a => a.id === id ? { ...a, archivedAt: new Date().toISOString(), isDefault: false } : a);
    return "archived";
  }
  accounts = accounts.filter(a => a.id !== id);
  return "deleted";
}
export function restoreDemoAccount(id: string) {
  accounts = accounts.map(a => a.id === id ? { ...a, archivedAt: null } : a);
}
export function setDemoOpeningBalance(id: string, balance: number | null, date: string | null) {
  accounts = accounts.map(a => a.id === id ? { ...a, openingBalance: balance, openingBalanceDate: balance === null ? null : date } : a);
}
export function addDemoTransfer(from: string, to: string, amount: number, date: string) {
  transfers = [{ id: `trf-demo-${crypto.randomUUID().slice(0, 8)}`, fromAccountId: from, toAccountId: to, amount, date, expenseId: null, incomeId: null }, ...transfers];
}
/** Insert a transfer that may already carry linked expense/income ids (sample-mode transfer linking). */
export function insertDemoTransfer(transfer: AccountTransfer) {
  transfers = [transfer, ...transfers];
}
export function patchDemoTransfer(id: string, patch: Partial<Pick<AccountTransfer, "expenseId" | "incomeId">>) {
  transfers = transfers.map(t => t.id === id ? { ...t, ...patch } : t);
}
export function removeDemoTransfer(id: string) {
  transfers = transfers.filter(t => t.id !== id);
}

/** Analysis block a sample-mode entry gets when the user picked an account (undefined for none). */
export function demoAnalysisFor(accountId: string | null | undefined): TransactionAnalysis | undefined {
  const account = accountId ? accounts.find(a => a.id === accountId) : undefined;
  return account ? { category: null, kind: "normal", accountId: account.id, accountName: account.name, transferId: null, refundExpenseId: null, refundCategory: null, balanceTreatment: "auto", balanceAnchor: null } : undefined;
}

/** Sample-mode version of an input that may carry an accountId: drops it and adds the analysis block. */
export function withDemoAccount<T extends { accountId?: string | null }>(input: T): Omit<T, "accountId"> & { analysis?: TransactionAnalysis } {
  const { accountId, ...rest } = input;
  const analysis = demoAnalysisFor(accountId);
  return analysis ? { ...rest, analysis } : rest;
}

/** Sample-mode edit: applies the input's fields to a row and moves its analysis to the new account only when the input names one. */
export function applyDemoEdit<R extends { analysis?: TransactionAnalysis }, T extends { accountId?: string | null }>(row: R, input: T): R {
  const { analysis, ...rest } = withDemoAccount(input);
  if (!("accountId" in input)) return { ...row, ...rest };
  const moved = analysis
    ? { ...(row.analysis ?? analysis), accountId: analysis.accountId, accountName: analysis.accountName }
    : row.analysis ? { ...row.analysis, accountId: null, accountName: null } : undefined;
  return { ...row, ...rest, analysis: moved };
}
