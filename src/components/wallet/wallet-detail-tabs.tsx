"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarClockIcon, ChevronRightIcon, ListIcon, SearchIcon, XIcon } from "@pongpakbn/icons";

import { EmptyState } from "@/components/shared/empty-state";
import { ListLoadingRows } from "@/components/shared/list-page";
import { ColumnHeader } from "@/components/shared/column-header";
import { DataTableCard } from "@/components/shared/data-table-card";
import { TablePagination } from "@/components/shared/table-pagination";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { TransactionDrawer } from "@/components/shared/transaction-drawer";
import { usePagination } from "@/hooks/use-pagination";
import { applyFeedView, feedType, monthOptions, FEED_TYPE_OPTIONS, type FeedColumn, type FeedFilters, type FeedSort, type FeedTypeFilter } from "@/lib/wallet-feed-table";
import { Card, CardContent } from "@/components/ui/card";
import { accountFeed, planProgress, type AccountFeedEntry } from "@/lib/wallet";
import type { InstallmentPlan, InstallmentState } from "@/lib/installments";
import { formatBillSchedule, formatCategory, formatCurrency, formatDate } from "@/lib/format";
import type { AccountTransfer, Expense, Income, RecurringBill } from "@/types/finance";
import { plural } from "@/lib/plural";

const LINK = "text-sm text-text-link underline";
const FEED_COLUMNS: { column: FeedColumn; label: string; align?: "right" }[] = [
  { column: "date", label: "Date" },
  { column: "label", label: "Transactions" },
  { column: "type", label: "Type" },
  { column: "amount", label: "Amount", align: "right" },
];
const NO_FILTERS: FeedFilters = { type: "", month: "" };

/**
 * The card's money in and out as a table (a list on a phone): global search, dropdown filters for type and month,
 * and a sort on every column. A row opens a drawer where the transaction can be edited, re-categorised or deleted
 * without leaving the card. Adding, bulk edit and export stay on /expenses and /incomes.
 */
export function CardTransactionsTab({ accountId, expenses, incomes, transfers, accountName, demo, onChanged }: { accountId: string; expenses: Expense[]; incomes: Income[]; transfers: AccountTransfer[]; accountName: (id: string) => string; demo: boolean; /** Reloads the card's data after an edit or delete. */ onChanged: () => void }) {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<FeedFilters>(NO_FILTERS);
  const [sort, setSort] = useState<FeedSort>({ column: "date", direction: "desc" });
  const [detailId, setDetailId] = useState<string | null>(null);
  const feed = accountFeed(accountId, expenses, incomes, transfers, accountName);
  const rows = applyFeedView(feed, search, filters, sort);
  const pagination = usePagination(rows, `${search}|${filters.type}|${filters.month}|${sort.column}${sort.direction}`);
  const filtering = search.trim() !== "" || filters.type !== "" || filters.month !== "";
  const clickSort = (column: FeedColumn) => setSort(current => current.column === column ? { column, direction: current.direction === "asc" ? "desc" : "asc" } : { column, direction: column === "date" || column === "amount" ? "desc" : "asc" });
  // A transfer with no expense or income row behind it has no detail to open.
  const sourceRow = (entry: AccountFeedEntry): Expense | Income | undefined => expenses.find(row => row.id === entry.id) ?? incomes.find(row => row.id === entry.id);
  const detail = detailId ? expenses.find(row => row.id === detailId) ?? incomes.find(row => row.id === detailId) : undefined;
  const open = (entry: AccountFeedEntry) => { if (sourceRow(entry)) setDetailId(entry.id); };
  const viewLabel = (row: AccountFeedEntry) => `View ${row.label}, ${formatDate(row.date)}, ${row.amount}`;

  return <DataTableCard title="Transactions" icon={<ListIcon />} summary={<>
    {plural(rows.length, "entry", "entries")}{filtering ? ` of ${feed.length}` : ""}
    {filtering ? <> · <button type="button" onClick={() => { setSearch(""); setFilters(NO_FILTERS); }} className={LINK}>Clear filters</button></> : null}
  </>}>
    <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
        <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search entry, type or amount…" aria-label="Search this card’s entries" className="px-8" />
        {search ? <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center text-text-secondary"><XIcon className="size-4" aria-hidden="true" /></button> : null}
      </div>
      <FieldSelect aria-label="Filter by type" className="w-full sm:ml-auto sm:w-40" value={filters.type} emptyLabel="All types" options={FEED_TYPE_OPTIONS.map(value => ({ value, label: value }))} onValueChange={value => setFilters(current => ({ ...current, type: value as FeedTypeFilter }))} />
      <FieldSelect aria-label="Filter by month" className="w-full sm:w-44" value={filters.month} emptyLabel="All months" options={monthOptions(feed)} onValueChange={value => setFilters(current => ({ ...current, month: value }))} />
    </div>
    {rows.length ? <>
      <div className="hidden md:block">
        <Table caption="This card’s entries">
          <TableHeader>
            <TableRow>
              {FEED_COLUMNS.map(({ column, label, align }) => <ColumnHeader key={column} label={label} align={align} sortDirection={sort.column === column ? sort.direction : null} onSort={() => clickSort(column)} />)}
              <TableHead className="w-12 text-right"><span className="sr-only">Details</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.rows.map(row => {
              const viewable = !!sourceRow(row);
              return <TableRow key={row.id} onClick={viewable ? () => open(row) : undefined} className={viewable ? "cursor-pointer transition-colors hover:bg-interactive-hover" : undefined}>
                <TableCell>{formatDate(row.date)}</TableCell>
                <TableCell className="break-words">{row.label}</TableCell>
                <TableCell>{feedType(row)}</TableCell>
                <TableCell className={row.direction === "in" ? "text-right font-medium tabular-nums text-feedback-success-foreground" : "text-right font-medium tabular-nums"}>{row.direction === "in" ? "+" : "−"}{formatCurrency(row.amount)}</TableCell>
                <TableCell className="text-right">{viewable ? <Button variant="ghost" size="icon-sm" onClick={event => { event.stopPropagation(); open(row); }} aria-label={viewLabel(row)}><ChevronRightIcon className="size-4" aria-hidden="true" /></Button> : null}</TableCell>
              </TableRow>;
            })}
          </TableBody>
        </Table>
      </div>
      {/* Phones: the same rows as a list; search and the two dropdowns above still apply, column sorting is desktop-only. */}
      <ul className="divide-y text-sm md:hidden" aria-label="This card’s entries, in the chosen order">
        {pagination.rows.map(row => {
          const viewable = !!sourceRow(row);
          return <li key={row.id} onClick={viewable ? () => open(row) : undefined} className={viewable ? "flex cursor-pointer items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-interactive-hover" : "flex items-start justify-between gap-3 px-4 py-3"}>
            <span className="min-w-0">
              <span className="block break-words">{row.label}</span>
              <span className="block text-xs text-text-secondary">{formatDate(row.date)}{row.transfer ? " · Transfer between accounts" : ""}</span>
            </span>
            <span className={row.direction === "in" ? "shrink-0 font-medium tabular-nums text-feedback-success-foreground" : "shrink-0 font-medium tabular-nums"}>{row.direction === "in" ? "+" : "−"}{formatCurrency(row.amount)}</span>
          </li>;
        })}
      </ul>
      <TablePagination pagination={pagination} />
    </> : <div className="p-4"><EmptyState size="sm" icon={<ListIcon className="size-6" aria-hidden="true" />} title={feed.length ? "No entries match the filter" : "No entries for this account yet"} description={feed.length ? undefined : "Entries tagged to this account appear here"} /></div>}
    {detail ? <TransactionDrawer key={detail.id} row={detail} demo={demo} onClose={() => setDetailId(null)} onChanged={onChanged} /> : null}
  </DataTableCard>;
}

/** Bills paid from or paying this card, and the installment plans paid with it. `plans` is null while they load. */
export function CardBillsTab({ accountId, bills, plans }: { accountId: string; bills: RecurringBill[]; plans: InstallmentState | null }) {
  const id = encodeURIComponent(accountId);
  const planRows = plans?.plans ?? [];
  return <Card><CardContent className="space-y-4">
    {bills.length || planRows.length ? <>
      {bills.length ? <section aria-label="Recurring bills"><h2 className="text-heading-sm">Recurring bills</h2>
        <ul className="divide-y text-sm">
          {bills.map(bill => <li key={bill.id} className="flex items-start justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className="block break-words">{bill.name}{bill.cardAccountId === accountId ? " · card payment" : ""}</span>
              <span className="block text-xs text-text-secondary">{formatBillSchedule(bill)} · {formatCategory(bill.category)}{bill.isActive ? "" : " · Paused"}</span>
            </span>
            <span className="shrink-0 font-medium tabular-nums">{formatCurrency(bill.amount)}</span>
          </li>)}
        </ul></section> : null}
      {planRows.length && plans ? <section aria-label="Installment plans"><h2 className="text-heading-sm">Installment plans</h2>
        <ul className="divide-y text-sm">{planRows.map(plan => <PlanRow key={plan.id} plan={plan} plans={plans} />)}</ul></section> : null}
    </> : plans ? <EmptyState size="sm" icon={<CalendarClockIcon className="size-6" aria-hidden="true" />} title="No bills or installment plans linked to this card yet" description="Link an account when you add a recurring bill or installment plan and it will appear here" /> : null}
    {plans ? null : <ListLoadingRows rows={2} />}
    {/* Centred under the empty state, left-aligned under a list. */}
    <p className={bills.length || planRows.length ? "flex flex-wrap gap-x-4 gap-y-1" : "flex flex-wrap justify-center gap-x-4 gap-y-1"}>
      <Link href={`/bills?account=${id}`} className={LINK}>View all bills for this account</Link>
      <Link href={`/bills?account=${id}#installments`} className={LINK}>Manage installment plans</Link>
    </p>
  </CardContent></Card>;
}

function PlanRow({ plan, plans }: { plan: InstallmentPlan; plans: InstallmentState }) {
  const progress = planProgress(plan, plans.payments);
  return <li className="flex items-start justify-between gap-3 py-3">
    <span className="min-w-0">
      <span className="block break-words">{plan.name}{plan.isActive ? "" : " · Paused"}</span>
      <span className="block text-xs text-text-secondary">Paid {progress.paid}/{progress.total} installments{progress.next ? ` · next due ${formatDate(progress.next.dueDate)}` : " · all paid"}</span>
    </span>
    {progress.next ? <span className="shrink-0 font-medium tabular-nums">{formatCurrency(progress.next.amount)}</span> : null}
  </li>;
}
