import { Alert } from "@pongpakbn/ui";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { isStatementStale, statementAgeDays } from "@/lib/statement-freshness";
import { plural } from "@/lib/plural";

/**
 * Says which day the bank figures are read up to. Bank balances come from statements only, so this is the age of
 * "Safe to spend". A gentle nudge to import again appears once it is more than a week old.
 */
export function StatementFreshness({ statementDate, today }: { statementDate: string | null; today: string }) {
  if (!statementDate) {
    return <p className="text-sm text-text-secondary">No bank data from a statement yet <Link href="/statements" className="text-text-link underline">Import statement</Link></p>;
  }
  const label = `Bank data up to ${formatDate(statementDate)} (from your statement)`;
  if (!isStatementStale(statementDate, today)) return <p className="text-sm text-text-secondary">{label}</p>;
  return (
    <Alert
      tone="warning"
      title={`${label} · ${plural(statementAgeDays(statementDate, today), "day")} ago`}
      action={<Link href="/statements" className={buttonVariants({ variant: "outline", size: "sm" })}>Update statement</Link>}
    />
  );
}
