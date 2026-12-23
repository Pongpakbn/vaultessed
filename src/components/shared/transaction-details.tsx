"use client";

import { EditIcon, SettingsIcon, TrashIcon } from "@pongpakbn/icons";
import { SignedAmount } from "@/components/shared/signed-amount";
import { DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { AnalysisBadges } from "@/components/shared/analysis-badges";
import { SourceTag } from "@/components/shared/source-tag";
import { StatementOriginDetails } from "@/components/shared/statement-origin-details";
import { formatCategory, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isStatementRecord } from "@/lib/statement-record";
import { expenseCategory, incomeCategory } from "@/lib/transaction-analysis";
import type { Expense, Income } from "@/types/finance";
import { storedLabel, displayNote } from "@/lib/stored-labels";

type Transaction = Expense | Income;

/** No financial writes here: actions use the existing forms and confirmations. */
/** Delete is always offered; edit and category/transfer/refund only when the host has no tabs of its own for them. */
export type TransactionActions = { onEdit?: () => void; onAnalyze?: () => void; onDelete: () => void };

export function TransactionDetails({ row, actions }: {
  row: Transaction;
  actions: TransactionActions;
}) {
  const expense = "expenseDate" in row;
  const statement = isStatementRecord(row);
  const occurred = row.occurredAt ?? row.statementOrigin?.occurred_at;
  const time = occurred && Number.isFinite(Date.parse(occurred))
    ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" }).format(new Date(occurred))
    : "No time given";
  const category = expense ? expenseCategory(row) : incomeCategory(row);
  const originalCategory = expense ? row.category : row.incomeType;
  const date = formatDate(expense ? row.expenseDate : row.incomeDate);
  const transactionFields = [
    ["Transaction date", date],
    ["Time (Thailand)", time],
    ["Category for reports", formatCategory(category)],
    ...(category !== originalCategory ? [["Original category", formatCategory(originalCategory)]] : []),
    ["Account", row.analysis?.accountName || "No account"],
  ];
  const amountTone = expense ? "text-feedback-danger-foreground" : "text-feedback-success-foreground";
  return <div className="space-y-5">
    <div className="flex flex-col gap-3 rounded-container-sm border bg-background-subtle p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4 dark:border-disabled-border dark:bg-surface-card">
      <div className="min-w-0 space-y-1.5 sm:flex-1">
        <div className="flex flex-wrap items-center gap-2"><span className="text-caption text-text-secondary">{expense ? "Money out" : "Money in"}</span>{expense && <ExpenseStatusBadge status={row.status} />}</div>
        <p className="break-words text-heading-sm font-semibold">{expense ? row.merchantName || row.statementOrigin?.description || "No payee" : formatCategory(row.incomeType)}</p>
        <AnalysisBadges analysis={row.analysis} />
      </div>
      <div className="shrink-0 tabular-nums sm:text-right">
        <p className={cn("text-heading-lg font-semibold", amountTone)}><SignedAmount sign={expense ? "-" : "+"} amount={row.amount} /></p>
        <p className="mt-1 text-caption text-text-secondary">{date} · {time}</p>
      </div>
    </div>
    <section aria-labelledby="tx-group-info" className="min-w-0 space-y-3">
      <h3 id="tx-group-info" className="text-label-md text-text-secondary">Entry details</h3>
      <dl className="grid gap-4 sm:grid-cols-2">
        {transactionFields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-caption text-text-secondary">{label}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}
        {!statement && expense && row.paymentMethod && <div className="min-w-0"><dt className="text-caption text-text-secondary">Payment method</dt><dd className="mt-1 break-words text-sm"><SourceTag variant="muted" label={storedLabel(row.paymentMethod)} /></dd></div>}
        <div className="min-w-0 sm:col-span-2"><dt className="text-caption text-text-secondary">Note</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm">{row.note ? displayNote(row.note) : "No note"}</dd></div>
      </dl>
    </section>
    {statement && <StatementOriginDetails record={row} />}
    <div className="space-y-3 border-t pt-4 dark:border-disabled-border">
      <p className="text-caption text-text-secondary">Changing the category or linking a transfer or refund changes the figures in reports</p>
      <DialogFooter>
        <Button variant="ghost" className="text-feedback-danger-foreground sm:mr-auto" onClick={actions.onDelete}><TrashIcon className="size-4" aria-hidden="true" />Delete entry…</Button>
        {actions.onAnalyze && <Button variant="outline" onClick={actions.onAnalyze}><SettingsIcon className="size-4" aria-hidden="true" />Category / transfer / refund</Button>}
        {!statement && actions.onEdit && <Button onClick={actions.onEdit}><EditIcon className="size-4" aria-hidden="true" />Edit entry</Button>}
      </DialogFooter>
    </div>
  </div>;
}
