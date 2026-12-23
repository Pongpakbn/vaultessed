// Cash entries are the only entries typed by hand; bank accounts get their rows from statements.
// These helpers pick the wallet a typed entry belongs to, so the form never has to ask about a bank account.

import { createFinancialAccount, getFinancialAccounts } from "@/lib/data/transaction-analysis";
import type { FinancialAccount } from "@/types/finance";

export const CASH_ACCOUNT_NAME = "Cash";

/** Cash wallets that can still take entries (not hidden), in the order the accounts are shown. */
export const cashWallets = (accounts: FinancialAccount[]) => accounts.filter(a => a.kind === "cash" && !a.archivedAt);

/** The wallet a new entry goes to without asking: the default one if it is cash, else the first. Null when there is none. */
export function defaultCashWalletId(accounts: FinancialAccount[]): string {
  const wallets = cashWallets(accounts);
  return (wallets.find(a => a.isDefault) ?? wallets[0])?.id ?? "";
}

/** Creates the "Cash" wallet the first time a cash entry is saved, and returns its id. */
export async function createCashWallet(): Promise<string> {
  await createFinancialAccount({ name: CASH_ACCOUNT_NAME, kind: "cash", institution: null, numberLast4: null });
  // The create call returns no id, so read the wallet back.
  const created = cashWallets(await getFinancialAccounts()).find(a => a.name === CASH_ACCOUNT_NAME) ?? cashWallets(await getFinancialAccounts())[0];
  if (!created) throw new Error("Could not create the cash account. Please try again");
  return created.id;
}
