import type { AccountDetails, AccountTransfer, FinancialAccount, TransactionAnalysis } from "@/types/finance";
import { api, ApiError, toApiError } from "@/lib/api-client";

/** Trimmed, validated account details. Throws a Thai message on bad input. */
export function cleanAccountDetails(input: AccountDetails): AccountDetails {
  const name = input.name.trim(), institution = input.institution?.trim() || null, numberLast4 = input.numberLast4?.trim() || null;
  if (!name || name.length > 60) throw new Error("The account name must be 1–60 characters");
  if (institution && institution.length > 40) throw new Error("The bank or provider name can be up to 40 characters");
  if (numberLast4 && !/^\d{4}$/.test(numberLast4)) throw new Error("Enter only the last 4 digits of the account number");
  if (!numberLast4 && (input.kind === "bank" || input.kind === "credit_card")) throw new Error("Bank accounts and cards need their last 4 digits");
  const day = (value: number | null | undefined, label: string) => {
    if (value == null) return null;
    if (!Number.isInteger(value) || value < 1 || value > 31) throw new Error(`${label} must be a day from 1 to 31`);
    return value;
  };
  // Cycle days belong to credit cards only; any other kind clears them.
  const isCard = input.kind === "credit_card";
  return { name, kind: input.kind, institution, numberLast4, statementDay: isCard ? day(input.statementDay, "Statement day") : null, dueDay: isCard ? day(input.dueDay, "Payment due day") : null };
}

// ---------- API calls ----------
// Every function below calls the Hono API (src/server). The API runs the query or RPC as the signed-in user in one
// transaction and sends back the database's own error (`pgCode` plus the exception token), which the messages below read.

type Failure = { code?: string; message: string; status: number };
const missingFunction = (e: Failure) => e.code === "PGRST202" || e.code === "42883";

async function run<T>(fn: () => Promise<T>, translate: (failure: Failure) => Error): Promise<T> {
  try { return await fn(); } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) throw new Error("Please sign in and connect to the database first");
      throw translate({ code: error.pgCode, message: error.message, status: error.status });
    }
    throw new Error("Could not connect. Please try again");
  }
}
/** Throws the ApiError for a failed response, otherwise returns the response typed as successful. */
async function ok<R extends Response>(res: R): Promise<R> { if (!res.ok) throw await toApiError(res); return res; }

function analysisMessage(error: Failure): Error {
  const m = error.message;
  return new Error(m.includes("refund_exceeds_expense") ? "Total refunds cannot be more than the original expense"
    : /invalid_refund/.test(m) ? "Enter a refund above 0 and a date from the purchase date up to today"
    : /transaction_already_linked|invalid_transfer_leg/.test(m) ? "The entry is already linked, or its amount or date does not match the transfer"
    : /invalid_accounts|account_not_found/.test(m) ? "Choose two different accounts of yours for from and to"
    : m.includes("balance_not_configured") ? "Set your actual balance before marking entries"
    : "Could not save. Please try again or contact your administrator");
}

export async function getFinancialAccounts(): Promise<FinancialAccount[]> {
  // Columns from migrations an older database lacks are simply absent from the rows; the list still loads.
  return run(async () => (await (await ok(await api.accounts.$get())).json()) as FinancialAccount[], e => new Error(e.message));
}

const needs: Record<string, string> = {
  needs_047: "A card’s statement and due days cannot be saved yet. Migration 047 must be installed first",
  needs_041: "The account type, bank and number cannot be saved yet. Migration 041 must be installed first",
};
const details = (d: AccountDetails) => ({ name: d.name, kind: d.kind, institution: d.institution, numberLast4: d.numberLast4, statementDay: d.statementDay ?? null, dueDay: d.dueDay ?? null });

/** Set (or clear, with null) an account's balance as of the end of `date`. Needs migration 037. */
export async function setAccountOpeningBalance(id: string, balance: number | null, date: string | null): Promise<void> {
  if (balance !== null && (!Number.isFinite(balance) || Math.abs(balance) > 10_000_000 || Math.round(balance * 100) / 100 !== balance)) throw new Error("The balance must be between −10,000,000 and 10,000,000 baht with up to 2 decimal places");
  if (balance !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) throw new Error("Choose the date of the balance");
  await run(async () => { await ok(await api.accounts[":id"]["opening-balance"].$put({ param: { id }, json: { balance, date: balance === null ? null : date } })); },
    e => new Error(e.code === "42703" ? "A balance per account cannot be set yet. Migration 037 must be installed first" : "Could not save the account balance. Please try again"));
}
export async function createFinancialAccount(input: AccountDetails): Promise<void> {
  const d = cleanAccountDetails(input);
  await run(async () => { await ok(await api.accounts.$post({ json: details(d) })); },
    e => new Error(needs[e.message] ?? (e.code === "23505" ? "An account with this name already exists" : "Could not add the account. Please try again")));
}
export async function updateFinancialAccount(id: string, input: AccountDetails): Promise<void> {
  const d = cleanAccountDetails(input);
  await run(async () => { await ok(await api.accounts[":id"].$patch({ param: { id }, json: details(d) })); },
    e => new Error(e.message.includes("account_is_bill_card") ? "This card is linked to a card payment bill, so its type cannot be changed. Unlink it from the bill first"
      : needs[e.message] ?? (e.code === "42703" ? "Accounts cannot be edited yet. Migration 041 must be installed first" : e.code === "23505" ? "An account with this name already exists" : "Could not save the account. Please try again")));
}
/** Deletes an unused account, or hides one that has history. Needs migration 041. */
export async function removeFinancialAccount(id: string): Promise<"deleted" | "archived"> {
  return run(async () => (await (await ok(await api.accounts[":id"].$delete({ param: { id } }))).json()).result,
    e => new Error(missingFunction(e) ? "Accounts cannot be deleted yet. Migration 041 must be installed first" : "Could not delete the account. Please try again"));
}
/** Marks one account as the default for new entries. Needs migration 042. */
export async function setDefaultAccount(id: string): Promise<void> {
  await run(async () => { await ok(await api.accounts[":id"].default.$post({ param: { id } })); },
    e => new Error(missingFunction(e) ? "A default account cannot be set yet. Migration 042 must be installed first" : /account_not_found/.test(e.message) ? "This account was not found or is hidden" : "Could not set the default account. Please try again"));
}
export async function restoreFinancialAccount(id: string): Promise<void> {
  await run(async () => { await ok(await api.accounts[":id"].restore.$post({ param: { id } })); }, () => new Error("Could not show the account again. Please try again"));
}
export async function getAccountTransfers(): Promise<AccountTransfer[]> {
  return run(async () => (await (await ok(await api.transfers.$get())).json()) as AccountTransfer[], e => new Error(e.message));
}
export async function saveTransactionAnalysis(direction: "expense" | "income", id: string, category: string | null, accountId: string | null, balanceTreatment: TransactionAnalysis["balanceTreatment"] | null = null) {
  await run(async () => { await ok(await api.transactions[":direction"][":id"].analysis.$put({ param: { direction, id }, json: { category, accountId, balanceTreatment } })); }, analysisMessage);
}
/** What the transfer suggestions need besides the entries: expenses that pay a bill or installment, and rejected suggestions. */
export async function getTransferMatchData(): Promise<{ paidExpenseIds: Set<string>; dismissals: { expenseId: string | null; incomeId: string | null }[]; dismissalsAvailable: boolean }> {
  const data = await run(async () => (await ok(await api.transfers["match-data"].$get())).json(), e => new Error(e.message));
  return { paidExpenseIds: new Set(data.paidExpenseIds), dismissals: data.dismissals, dismissalsAvailable: data.dismissalsAvailable };
}
function transferMessage(e: Failure): Error {
  return new Error(missingFunction(e) ? "This is not available yet. Migration 046 must be installed first"
    : /transaction_already_linked|invalid_transfer_leg/.test(e.message) ? "Some entries are already linked, or their amounts or dates do not match. Reload and check again. No pairs have been saved"
    : /invalid_accounts|account_not_found/.test(e.message) ? "Choose two different accounts of yours for from and to"
    : /invalid_batch/.test(e.message) || (e.status === 400 && !e.code) ? "Choose 1–200 pairs at a time"
    : "Could not save. Please try again");
}
export type TransferPairInput = { from: string; to: string; amount: number; date: string; expenseId: string | null; incomeId: string | null };
/** Links every pair or none. Needs migration 046. */
export async function linkTransferPairs(pairs: TransferPairInput[]): Promise<number> {
  return run(async () => (await (await ok(await api.transfers.pairs.$post({ json: { pairs } }))).json()).count, transferMessage);
}
export async function dismissTransferMatch(expenseId: string | null, incomeId: string | null): Promise<void> {
  await run(async () => { await ok(await api.transfers.dismissals.$post({ json: { expenseId, incomeId } })); }, transferMessage);
}
export async function clearTransferDismissals(): Promise<number> {
  return run(async () => (await (await ok(await api.transfers.dismissals.$delete())).json()).count, transferMessage);
}
export async function recordRefund(expenseId: string, input: { incomeId: string } | { amount: number; date: string }) {
  await run(async () => { await ok(await api.refunds.$post({ json: { expenseId, ...input } })); }, analysisMessage);
}
export async function clearRefundLink(incomeId: string) {
  await run(async () => { await ok(await api.refunds[":id"].$delete({ param: { id: incomeId } })); }, analysisMessage);
}
export async function recordAccountTransfer(from: string, to: string, amount: number, date: string, expenseId: string | null = null, incomeId: string | null = null) {
  await run(async () => { await ok(await api.transfers.$post({ json: { from, to, amount, date, expenseId, incomeId } })); }, analysisMessage);
}
export async function linkTransferLeg(transferId: string, direction: "expense" | "income", recordId: string) {
  await run(async () => { await ok(await api.transfers[":id"].legs.$post({ param: { id: transferId }, json: { direction, recordId } })); }, analysisMessage);
}
export async function removeAccountTransfer(id: string) {
  await run(async () => { await ok(await api.transfers[":id"].$delete({ param: { id } })); }, analysisMessage);
}
