import { historyStart, normalizeMonthStart, type SnapshotInputs } from "../../domain/finance/snapshot";
import type { AccountTransfer, FinancialAccount } from "../../types/finance";
import type { Db } from "../db/client";
import { attempt } from "../db/attempt";
import { listAccounts, listTransfers } from "./accounts.repo";
import { installmentState, listBills } from "./bills.repo";
import { getSettings } from "./settings.repo";
import { listExpenses, listIncomes } from "./transactions.repo";

/**
 * Everything one dashboard load needs, read in one transaction so the numbers agree with each other.
 * Settings and accounts first: the stated-balance day and the oldest opening balance decide how far back to read.
 */
export async function snapshotInputs(tx: Db, userId: string, monthStart: string, now: Date): Promise<SnapshotInputs> {
  const month = normalizeMonthStart(monthStart);
  const settings = await getSettings(tx, userId);
  const usesAccounts = settings?.balanceSource === "accounts";
  // The home page tabs and the transfer count need the accounts whatever the balance source is, but a failed read
  // only matters when the balance depends on it.
  const read = await attempt(tx, async (s) => ({ accounts: await listAccounts(s, userId), transfers: await listTransfers(s, userId) }));
  if (!read.ok && usesAccounts) throw read.error;
  const { accounts, transfers }: { accounts: FinancialAccount[]; transfers: AccountTransfer[] } = read.ok ? read.value : { accounts: [], transfers: [] };

  const openings = accounts.filter((a) => !a.archivedAt && a.openingBalanceDate).map((a) => a.openingBalanceDate!).sort();
  const from = historyStart(month, now, settings, openings[0] ?? null);

  const [expenses, incomes, bills, installments] = await Promise.all([
    listExpenses(tx, userId, { since: from }),
    listIncomes(tx, userId, undefined, from),
    listBills(tx, userId),
    installmentState(tx, userId),
  ]);
  return { from, settings, accounts, transfers, expenses, incomes, bills, installments };
}
