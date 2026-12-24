import Link from "next/link";

import { formatCurrency } from "@/lib/format";
import { plural } from "@/lib/plural";
import type { SafeToSpendResult } from "@/types/finance";

/** Says how entries that may already be in the typed balance were counted, and where to settle them; nothing when there are none. */
export function UnclearEntriesHint({ result, className }: { result: SafeToSpendResult; className?: string }) {
  const count = result.balanceReviewCount ?? 0;
  if (!count || result.balanceSource === "accounts") return null;
  const expenses = result.unclearExpenses ?? 0;
  const incomes = result.unclearIncomes ?? 0;
  const counted = [
    ...(expenses > 0 ? [`${formatCurrency(expenses)} of expenses is taken off`] : []),
    ...(incomes > 0 ? [`${formatCurrency(incomes)} of income is not added`] : []),
  ].join(" and ");
  return <span className={className}>
    {plural(count, "entry", "entries")} may already be in the balance you set. To be careful, {counted}.{" "}
    <Link href="/balance-review" className="underline">Check unclear entries</Link>
  </span>;
}
