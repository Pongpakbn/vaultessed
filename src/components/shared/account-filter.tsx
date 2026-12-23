"use client";

import { FieldSelect } from "@/components/shared/field-select";
import { ACCOUNT_FILTER_NONE, accountOptionLabel } from "@/lib/account-kinds";
import type { FinancialAccount } from "@/types/finance";

/** Filter entries by account. `accounts` should include hidden ones, which are marked, since old entries still use them. */
export function AccountFilter({ accounts, value, onChange, className }: { accounts: FinancialAccount[]; value: string; onChange: (value: string) => void; className?: string }) {
  if (!accounts.length) return null;
  const options = [
    { value: ACCOUNT_FILTER_NONE, label: "No account" },
    ...accounts.map(a => ({ value: a.id, label: a.archivedAt ? `${accountOptionLabel(a)} (hidden)` : accountOptionLabel(a) })),
  ];
  return <div className={className ?? "mb-4 sm:w-64"}>
    <FieldSelect className="w-full" prefix="Account" aria-label="Filter by account" value={value === "all" ? "" : value} onValueChange={v => onChange(v || "all")} emptyLabel="All" options={options} />
  </div>;
}
