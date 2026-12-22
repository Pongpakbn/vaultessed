import { ChevronDownIcon } from "@pongpakbn/icons";
import { isStatementRecord } from "@/lib/statement-record";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";

export function StatementOriginDetails({ record }: { record: Expense | Income }) {
  if (!isStatementRecord(record)) return null;
  const origin = record.statementOrigin;
  return <details className="group whitespace-normal rounded-container-sm border bg-background-subtle px-4 py-3 text-xs font-normal dark:border-disabled-border dark:bg-surface-card">
    <summary className="wds-focus-ring flex cursor-pointer list-none items-center justify-between gap-2 text-label-md text-text-primary [&::-webkit-details-marker]:hidden"><span className="min-w-0">Original data from the SCB statement</span><ChevronDownIcon className="size-4 shrink-0 text-text-secondary transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
    <div className="mt-3 space-y-1 break-words text-text-secondary">
      {!origin || origin.legacy ? <p>Imported by an earlier version, so the original data is incomplete</p> : <>
        <p>{formatDate(origin.date)} · page {origin.page} · {origin.direction === "income" ? "Money in" : "Money out"} {formatCurrency(origin.amount)}</p>
        {origin.balance != null ? <p>Current balance {formatCurrency(origin.balance)}</p> : null}
        <p>{origin.description}</p>
        <p className="whitespace-pre-wrap">{origin.raw_text}</p>
      </>}
    </div>
  </details>;
}
