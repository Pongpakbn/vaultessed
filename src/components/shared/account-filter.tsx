"use client";

import { FieldSelect } from "@/components/shared/field-select";
import { ACCOUNT_FILTER_NONE, accountOptionLabel } from "@/lib/account-kinds";
import type { FinancialAccount } from "@/types/finance";

/** Filter entries by account. `accounts` should include hidden ones, which are marked, since old entries still use them. */
export function AccountFilter({ accounts, value, onChange, className }: { accounts: FinancialAccount[]; value: string; onChange: (value: string) => void; className?: string }) {
  if (!accounts.length) return null;
  const options = [
    { value: ACCOUNT_FILTER_NONE, label: "ยังไม่ระบุบัญชี" },
    ...accounts.map(a => ({ value: a.id, label: a.archivedAt ? `${accountOptionLabel(a)} (ซ่อนไว้)` : accountOptionLabel(a) })),
  ];
  return <div className={className ?? "mb-4 sm:w-64"}>
    <FieldSelect className="w-full" prefix="บัญชี" aria-label="กรองตามบัญชี" value={value === "all" ? "" : value} onValueChange={v => onChange(v || "all")} emptyLabel="ทุกบัญชี" options={options} />
  </div>;
}
