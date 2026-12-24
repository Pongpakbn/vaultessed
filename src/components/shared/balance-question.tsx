"use client";

import { SegmentedControl } from "@/components/shared/segmented-control";
import { formatCurrency } from "@/lib/format";
import type { BalanceAnswer } from "@/lib/balance-question";
import { cn } from "@/lib/utils";

/** Asked in an entry form when the entry may already be in the balance the user typed. Never blocks saving: "Not sure" is an answer. */
export function BalanceQuestion({ balance, balanceAsOf, value, onChange, className }: {
  balance: number; balanceAsOf: string; value: BalanceAnswer; onChange: (value: BalanceAnswer) => void; className?: string;
}) {
  const question = "Is this already in the balance you set?";
  const checkedAt = new Date(balanceAsOf).toLocaleString("en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
  return <div className={cn("space-y-2", className)}>
    <p className="text-sm font-medium" aria-hidden="true">{question}</p>
    <SegmentedControl<BalanceAnswer> label={question} fullWidth value={value} onChange={onChange} options={[["auto", "Not sure"], ["included", "Yes"], ["after", "No"]]} />
    <p className="text-xs text-text-secondary">You set {formatCurrency(balance)} on {checkedAt}. If you are not sure, this is taken off what is safe to spend until you check it</p>
  </div>;
}
