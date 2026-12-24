import Link from "next/link";

import type { FinancialAccount } from "@/types/finance";

/** Says which cards need a statement day for a closer safe-to-spend amount; nothing when none do. */
export function StatementDayHint({ cardIds = [], accounts = [], className }: { cardIds?: string[]; accounts?: Pick<FinancialAccount, "id" | "name">[]; className?: string }) {
  const names = accounts.filter(account => cardIds.includes(account.id)).map(account => account.name);
  if (!names.length) return null;
  return <span className={className}>
    The full {names.join(", ")} bill is set aside because no statement day is set, so some card spending may be counted twice.{" "}
    <Link href="/wallet?view=manage" className="underline">Set the statement day</Link>
  </span>;
}
