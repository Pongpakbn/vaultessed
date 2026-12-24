import type { AccountKind, FinancialAccount } from "@/types/finance";

export const ACCOUNT_KINDS: readonly { value: AccountKind; label: string }[] = [
  { value: "bank", label: "Bank account" },
  { value: "credit_card", label: "Credit card" },
  { value: "ewallet", label: "E-wallet" },
  { value: "cash", label: "Cash" },
  { value: "savings", label: "Savings/emergency fund" },
  { value: "investment", label: "Investment account" },
  { value: "other", label: "Other" },
];

/** Ids of the credit cards: an installment paid with one is already in the card's balance, so it is not counted again. */
export const creditCardIds = (accounts: FinancialAccount[]): ReadonlySet<string> =>
  new Set(accounts.filter(a => a.kind === "credit_card").map(a => a.id));

/** Statement day of each credit card that has one set. */
export const cardStatementDays = (accounts: FinancialAccount[]): ReadonlyMap<string, number> =>
  new Map(accounts.flatMap(a => a.kind === "credit_card" && a.statementDay ? [[a.id, a.statementDay] as const] : []));

export const accountKindLabel = (kind: AccountKind | undefined) => ACCOUNT_KINDS.find(k => k.value === kind)?.label ?? "";

/** Cash has no institution or number to match a statement against. */
export const kindHasNumber = (kind: AccountKind) => kind !== "cash";

/** "Bank account · SCB · ••1234", leaving out what is not set. */
export function accountDetailLine(account: FinancialAccount): string {
  if (!account.kind) return "";
  return [account.kind !== "other" ? accountKindLabel(account.kind) : "", account.institution ?? "", account.numberLast4 ? `••${account.numberLast4}` : ""]
    .filter(Boolean).join(" · ");
}

/** Accounts whose last 4 digits match the number found in a statement. */
export const accountsMatchingNumber = (accounts: FinancialAccount[], last4: string | null) =>
  last4 ? accounts.filter(a => !a.archivedAt && a.numberLast4 === last4) : [];

/** Other ways an account's institution may be written for the bank a parser reports (compared in lower case). */
const BANK_NAMES: Record<string, readonly string[]> = { SCB: ["scb", "ไทยพาณิชย์", "siam commercial"] };
const institutionIs = (institution: string, bank: string) => {
  const text = institution.trim().toLowerCase();
  return [bank.toLowerCase(), ...(BANK_NAMES[bank] ?? [])].some(name => text.includes(name));
};

/**
 * Accounts a statement belongs to: the last 4 digits match, the account is the kind of account the statement is
 * (a deposit statement is a bank account; accounts saved before kinds existed count as bank), and, when the account
 * names its institution, it is the bank that wrote the statement. Needs the digits; without them nothing matches.
 */
export function accountsMatchingStatement(accounts: FinancialAccount[], statement: { last4: string | null; bank?: string; kind?: "deposit" | "credit_card" }): FinancialAccount[] {
  const wanted = statement.kind === "credit_card" ? "credit_card" : "bank";
  return accountsMatchingNumber(accounts, statement.last4).filter(a =>
    (a.kind ?? "bank") === wanted && (!statement.bank || !a.institution?.trim() || institutionIs(a.institution, statement.bank)));
}

/** Whether a statement has an account to belong to. The importer reads bank (deposit) statements only; accounts
 *  saved before kinds existed count, because nothing says they are not bank accounts. */
export const hasStatementAccount = (accounts: FinancialAccount[]) =>
  accounts.some(a => !a.archivedAt && (a.kind ?? "bank") === "bank");

const KIND_ORDER: Record<AccountKind, number> = { bank: 0, credit_card: 1, ewallet: 2, cash: 3, savings: 4, investment: 5, other: 6 };

/** Order used wherever accounts are listed or picked: default first, then by kind, then by name. */
export const sortAccounts = (accounts: FinancialAccount[]): FinancialAccount[] =>
  [...accounts].sort((a, b) =>
    Number(!!b.isDefault) - Number(!!a.isDefault)
    || KIND_ORDER[a.kind ?? "other"] - KIND_ORDER[b.kind ?? "other"]
    || a.name.localeCompare(b.name, "th"));

/** The default account, ignoring one that has been hidden. */
export const defaultAccount = (accounts: FinancialAccount[]): FinancialAccount | null =>
  accounts.find(a => a.isDefault && !a.archivedAt) ?? null;

/** "SCB Savings ••4821" - the name, plus the last 4 digits when set. */
export const accountOptionLabel = (a: FinancialAccount) =>
  a.numberLast4 && !a.name.includes(a.numberLast4) ? `${a.name} ••${a.numberLast4}` : a.name;

/** Payment method a kind of account implies for a new expense; null when it implies none. */
export const paymentMethodForKind = (kind: AccountKind | undefined): string | null =>
  kind === "cash" ? "เงินสด" : kind === "credit_card" ? "บัตรเครดิต" : null;

/** Message for errors from the create-with-account RPCs (migration 043). */
export function accountWriteError(error: { code?: string; message?: string } | null): string | null {
  if (!error) return null;
  if (error.code === "PGRST202" || error.code === "42883") return "An account cannot be set while saving yet. Migration 043 must be installed first. What you entered is still here";
  if (/account_not_found/.test(error.message ?? "")) return "This account was not found or is hidden. Please choose another account";
  return null;
}

/** Filter value for entries that have no account. Any other value besides "all" is an account id. */
export const ACCOUNT_FILTER_NONE = "none";
export const matchesAccountFilter = (row: { analysis?: { accountId: string | null } }, filter: string) =>
  filter === "all" || (filter === ACCOUNT_FILTER_NONE ? !row.analysis?.accountId : row.analysis?.accountId === filter);
