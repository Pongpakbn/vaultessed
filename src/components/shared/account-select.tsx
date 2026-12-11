"use client";

import { FieldSelect } from "@/components/shared/field-select";
import { Label } from "@/components/ui/label";
import { accountOptionLabel } from "@/lib/account-kinds";
import type { FinancialAccount } from "@/types/finance";

/** Account picker for a new entry. Renders nothing when the user has no accounts. */
export function AccountSelect({ id, accounts, value, onChange, disabled, className }: {
  id: string; accounts: FinancialAccount[]; value: string; onChange: (id: string) => void; disabled?: boolean; className?: string;
}) {
  if (!accounts.length) return null;
  return <div className={className ?? "space-y-2"}>
    <Label htmlFor={id}>บัญชี</Label>
    <FieldSelect id={id} className="h-12 w-full" disabled={disabled} value={value} onValueChange={onChange} emptyLabel="ไม่ระบุบัญชี"
      options={accounts.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
  </div>;
}
