import { todayInBangkok } from "@/lib/dates";
import type { AccountTransfer, FinancialAccount } from "@/types/finance";

// Sample-mode accounts and transfers (no Supabase). Module-level like the demo ledger: shared by the
// Accounts page and the home total, survives client navigation, resets on reload.

function lastDayOfPreviousMonth() {
  const [y, m] = todayInBangkok().split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
}

let accounts: FinancialAccount[] = [
  { id: "acc-demo-1", name: "SCB ออมทรัพย์", openingBalance: 25_000, openingBalanceDate: lastDayOfPreviousMonth() },
  { id: "acc-demo-2", name: "กสิกร เงินเดือน" },
  { id: "acc-demo-3", name: "เงินสด" },
];
let transfers: AccountTransfer[] = [
  { id: "trf-demo-1", fromAccountId: "acc-demo-2", toAccountId: "acc-demo-1", amount: 10_000, date: todayInBangkok().slice(0, 8) + "01", expenseId: null, incomeId: null },
];

export const getDemoAccounts = () => accounts;
export const getDemoTransfers = () => transfers;
export function addDemoAccount(name: string) {
  accounts = [...accounts, { id: `acc-demo-${crypto.randomUUID().slice(0, 8)}`, name: name.trim() }];
}
export function setDemoOpeningBalance(id: string, balance: number | null, date: string | null) {
  accounts = accounts.map(a => a.id === id ? { ...a, openingBalance: balance, openingBalanceDate: balance === null ? null : date } : a);
}
export function addDemoTransfer(from: string, to: string, amount: number, date: string) {
  transfers = [{ id: `trf-demo-${crypto.randomUUID().slice(0, 8)}`, fromAccountId: from, toAccountId: to, amount, date, expenseId: null, incomeId: null }, ...transfers];
}
export function removeDemoTransfer(id: string) {
  transfers = transfers.filter(t => t.id !== id);
}
