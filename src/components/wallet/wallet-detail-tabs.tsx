"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarClockIcon, ChevronRightIcon, ListIcon, SearchIcon, XIcon } from "@pongpakbn/icons";

import { EmptyState } from "@/components/shared/empty-state";
import { ColumnHeader } from "@/components/shared/column-header";
import { DataTableCard } from "@/components/shared/data-table-card";
import { TablePagination } from "@/components/shared/table-pagination";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/field-select";
import { CardTransactionManager } from "@/components/wallet/card-transaction-manager";
import { usePagination } from "@/hooks/use-pagination";
import { applyFeedView, feedType, monthOptions, FEED_TYPE_OPTIONS, type FeedColumn, type FeedFilters, type FeedSort, type FeedTypeFilter } from "@/lib/wallet-feed-table";
import { Card, CardContent } from "@/components/ui/card";
import { accountFeed, planProgress, type AccountFeedEntry } from "@/lib/wallet";
import type { InstallmentPlan, InstallmentState } from "@/lib/installments";
import { formatBillSchedule, formatCategory, formatCurrency, formatDate } from "@/lib/format";
import type { AccountTransfer, Expense, Income, RecurringBill } from "@/types/finance";

const LINK = "text-sm text-text-link underline";
const FEED_COLUMNS: { column: FeedColumn; label: string; align?: "right" }[] = [
  { column: "date", label: "วันที่" },
  { column: "label", label: "รายการ" },
  { column: "type", label: "ประเภท" },
  { column: "amount", label: "ยอดเงิน", align: "right" },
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
  const id = encodeURIComponent(accountId);
  const filtering = search.trim() !== "" || filters.type !== "" || filters.month !== "";
  const clickSort = (column: FeedColumn) => setSort(current => current.column === column ? { column, direction: current.direction === "asc" ? "desc" : "asc" } : { column, direction: column === "date" || column === "amount" ? "desc" : "asc" });
  // A transfer with no expense or income row behind it has no detail to open.
  const sourceRow = (entry: AccountFeedEntry): Expense | Income | undefined => expenses.find(row => row.id === entry.id) ?? incomes.find(row => row.id === entry.id);
  const detail = detailId ? expenses.find(row => row.id === detailId) ?? incomes.find(row => row.id === detailId) : undefined;
  const open = (entry: AccountFeedEntry) => { if (sourceRow(entry)) setDetailId(entry.id); };
  const viewLabel = (row: AccountFeedEntry) => `ดูรายละเอียด ${row.label} วันที่ ${formatDate(row.date)} ยอด ${row.amount}`;

  return <DataTableCard title="รายการ" icon={<ListIcon />} summary={<>
    {rows.length} รายการ{filtering ? ` จากทั้งหมด ${feed.length}` : ""}
    {filtering ? <> · <button type="button" onClick={() => { setSearch(""); setFilters(NO_FILTERS); }} className={LINK}>ล้างตัวกรอง</button></> : null}
  </>}>
    <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
        <Input value={search} onChange={event => setSearch(event.target.value)} placeholder="ค้นหารายการ ประเภท หรือยอดเงิน…" aria-label="ค้นหารายการของบัตรนี้" className="px-8" />
        {search ? <button type="button" onClick={() => setSearch("")} aria-label="ล้างคำค้นหา" className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center text-text-secondary"><XIcon className="size-4" aria-hidden="true" /></button> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/expenses?account=${id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>ดูรายจ่ายทั้งหมด</Link>
        <Link href={`/incomes?account=${id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>ดูรายรับทั้งหมด</Link>
      </div>
      <FieldSelect aria-label="กรองตามประเภท" className="w-full sm:ml-auto sm:w-40" value={filters.type} emptyLabel="ทุกประเภท" options={FEED_TYPE_OPTIONS.map(value => ({ value, label: value }))} onValueChange={value => setFilters(current => ({ ...current, type: value as FeedTypeFilter }))} />
      <FieldSelect aria-label="กรองตามเดือน" className="w-full sm:w-44" value={filters.month} emptyLabel="ทุกเดือน" options={monthOptions(feed)} onValueChange={value => setFilters(current => ({ ...current, month: value }))} />
    </div>
    {rows.length ? <>
      <div className="hidden md:block">
        <Table caption="รายการของบัตรนี้">
          <TableHeader>
            <TableRow>
              {FEED_COLUMNS.map(({ column, label, align }) => <ColumnHeader key={column} label={label} align={align} sortDirection={sort.column === column ? sort.direction : null} onSort={() => clickSort(column)} />)}
              <TableHead className="w-12 text-right"><span className="sr-only">รายละเอียด</span></TableHead>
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
      <ul className="divide-y text-sm md:hidden" aria-label="รายการของบัตรนี้ เรียงตามที่เลือก">
        {pagination.rows.map(row => {
          const viewable = !!sourceRow(row);
          return <li key={row.id} onClick={viewable ? () => open(row) : undefined} className={viewable ? "flex cursor-pointer items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-interactive-hover" : "flex items-start justify-between gap-3 px-4 py-3"}>
            <span className="min-w-0">
              <span className="block break-words">{row.label}</span>
              <span className="block text-xs text-text-secondary">{formatDate(row.date)}{row.transfer ? " · โอนระหว่างบัญชี" : ""}</span>
            </span>
            <span className={row.direction === "in" ? "shrink-0 font-medium tabular-nums text-feedback-success-foreground" : "shrink-0 font-medium tabular-nums"}>{row.direction === "in" ? "+" : "−"}{formatCurrency(row.amount)}</span>
          </li>;
        })}
      </ul>
      <TablePagination pagination={pagination} />
    </> : <div className="p-4"><EmptyState size="sm" icon={<ListIcon className="size-6" aria-hidden="true" />} title={feed.length ? "ไม่พบรายการที่ตรงกับตัวกรอง" : "ยังไม่มีรายการที่ระบุบัญชีนี้"} description={feed.length ? undefined : "รายการที่ระบุบัญชีนี้ไว้จะขึ้นที่นี่"} /></div>}
    {detail ? <CardTransactionManager key={detail.id} row={detail} demo={demo} onClose={() => setDetailId(null)} onChanged={onChanged} /> : null}
  </DataTableCard>;
}

/** Bills paid from or paying this card, and the installment plans paid with it. `plans` is null while they load. */
export function CardBillsTab({ accountId, bills, plans }: { accountId: string; bills: RecurringBill[]; plans: InstallmentState | null }) {
  const id = encodeURIComponent(accountId);
  const planRows = plans?.plans ?? [];
  return <Card><CardContent className="space-y-4">
    {bills.length || planRows.length ? <>
      {bills.length ? <section aria-label="บิลประจำ"><h2 className="text-heading-sm">บิลประจำ</h2>
        <ul className="divide-y text-sm">
          {bills.map(bill => <li key={bill.id} className="flex items-start justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className="block break-words">{bill.name}{bill.cardAccountId === accountId ? " · ค่าบัตร" : ""}</span>
              <span className="block text-xs text-text-secondary">{formatBillSchedule(bill)} · {formatCategory(bill.category)}{bill.isActive ? "" : " · พักติดตาม"}</span>
            </span>
            <span className="shrink-0 font-medium tabular-nums">{formatCurrency(bill.amount)}</span>
          </li>)}
        </ul></section> : null}
      {planRows.length && plans ? <section aria-label="แผนผ่อน"><h2 className="text-heading-sm">แผนผ่อน</h2>
        <ul className="divide-y text-sm">{planRows.map(plan => <PlanRow key={plan.id} plan={plan} plans={plans} />)}</ul></section> : null}
    </> : <EmptyState size="sm" icon={<CalendarClockIcon className="size-6" aria-hidden="true" />} title={plans ? "ยังไม่มีบิลหรือแผนผ่อนที่ผูกกับบัตรนี้" : "กำลังโหลดแผนผ่อน"} description={plans ? "ผูกบัญชีตอนเพิ่มบิลประจำหรือแผนผ่อน แล้วจะขึ้นที่นี่" : undefined} />}
    {/* Centred under the empty state, left-aligned under a list. */}
    <p className={bills.length || planRows.length ? "flex flex-wrap gap-x-4 gap-y-1" : "flex flex-wrap justify-center gap-x-4 gap-y-1"}>
      <Link href={`/bills?account=${id}`} className={LINK}>ดูบิลทั้งหมดของบัญชีนี้</Link>
      <Link href={`/bills?account=${id}#installments`} className={LINK}>จัดการแผนผ่อน</Link>
    </p>
  </CardContent></Card>;
}

function PlanRow({ plan, plans }: { plan: InstallmentPlan; plans: InstallmentState }) {
  const progress = planProgress(plan, plans.payments);
  return <li className="flex items-start justify-between gap-3 py-3">
    <span className="min-w-0">
      <span className="block break-words">{plan.name}{plan.isActive ? "" : " · พักติดตาม"}</span>
      <span className="block text-xs text-text-secondary">จ่ายแล้ว {progress.paid}/{progress.total} งวด{progress.next ? ` · งวดถัดไป ${formatDate(progress.next.dueDate)}` : " · จ่ายครบแล้ว"}</span>
    </span>
    {progress.next ? <span className="shrink-0 font-medium tabular-nums">{formatCurrency(progress.next.amount)}</span> : null}
  </li>;
}
