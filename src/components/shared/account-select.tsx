"use client";

import { FieldSelect } from "@/components/shared/field-select";
import { Field } from "@pongpakbn/ui";
import { accountOptionLabel } from "@/lib/account-kinds";
import type { FinancialAccount } from "@/types/finance";

/** Account picker for a new entry. Renders nothing when the user has no accounts. */
export function AccountSelect({ id, accounts, value, onChange, disabled, className, controlClassName = "h-12 w-full" }: {
  id: string; accounts: FinancialAccount[]; value: string; onChange: (id: string) => void; disabled?: boolean; className?: string; controlClassName?: string;
}) {
  if (!accounts.length) return null;
  return <Field label="บัญชี" id={id} className={className}>
    <FieldSelect id={id} className={controlClassName} disabled={disabled} value={value} onValueChange={onChange} emptyLabel="ไม่ระบุบัญชี"
      options={accounts.map(a => ({ value: a.id, label: accountOptionLabel(a) }))} />
  </Field>;
}
