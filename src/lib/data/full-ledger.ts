import { getAccountTransfers } from "./transaction-analysis";
import { getExpenses } from "./expenses";
import { getIncomes } from "./incomes";
import type { AccountTransfer, Expense, Income } from "@/types/finance";

export type FullLedger = { expenses: Expense[]; incomes: Income[]; transfers: AccountTransfer[] };

/**
 * Every expense, income and transfer, for the few screens that need the whole history (account total, transfer suggestions).
 *
 * Why: the home page mounts several of those at once and each read the whole ledger on its own, so one visit did the same
 * full scan up to four times. Callers that start while a read is running now share it.
 * Why only in flight: nothing is kept afterwards, so a read that starts after a save always sees the save (a timed cache
 * would show the old total for a few seconds after the user adds an entry).
 * Watch out: callers get the same arrays, so do not mutate them.
 */
let inFlight: Promise<FullLedger> | null = null;

export function getFullLedger(): Promise<FullLedger> {
  if (!inFlight) {
    const read = Promise.all([getExpenses("all"), getIncomes(), getAccountTransfers()]).then(([expenses, incomes, transfers]) => ({ expenses, incomes, transfers }));
    inFlight = read;
    // Cleared on success and failure alike, so one failed read is not served again.
    const clear = () => { if (inFlight === read) inFlight = null; };
    read.then(clear, clear);
  }
  return inFlight;
}
