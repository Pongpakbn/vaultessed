import type { AccountKind, FinancialAccount } from "@/types/finance";

export const ACCOUNT_KINDS: readonly { value: AccountKind; label: string }[] = [
  { value: "bank", label: "บัญชีธนาคาร" },
  { value: "credit_card", label: "บัตรเครดิต" },
  { value: "ewallet", label: "e-wallet" },
  { value: "cash", label: "เงินสด" },
  { value: "other", label: "อื่น ๆ" },
];

export const accountKindLabel = (kind: AccountKind | undefined) => ACCOUNT_KINDS.find(k => k.value === kind)?.label ?? "";

/** Cash has no institution or number to match a statement against. */
export const kindHasNumber = (kind: AccountKind) => kind !== "cash";

/** "บัญชีธนาคาร · SCB · ••1234", leaving out what is not set. */
export function accountDetailLine(account: FinancialAccount): string {
  if (!account.kind) return "";
  return [account.kind !== "other" ? accountKindLabel(account.kind) : "", account.institution ?? "", account.numberLast4 ? `••${account.numberLast4}` : ""]
    .filter(Boolean).join(" · ");
}

/** Accounts whose last 4 digits match the number found in a statement. */
export const accountsMatchingNumber = (accounts: FinancialAccount[], last4: string | null) =>
  last4 ? accounts.filter(a => !a.archivedAt && a.numberLast4 === last4) : [];
