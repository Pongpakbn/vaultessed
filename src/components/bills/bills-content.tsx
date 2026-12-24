"use client";

// /bills page data + interactions.
//
// Data source comes from useBillsSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-bills-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation (including the active toggle). Failures keep
// the previous list and surface a readable Thai error; successes show
// a brief confirmation toast.

import { useDemoMode } from "@/components/layout/demo-mode";
import { AlertCircleIcon, CalendarClockIcon, CheckCircleIcon, PlusIcon } from "@pongpakbn/icons";
import { EmptyBoxIllustration } from "@pongpakbn/illustrations";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { useEffect, useMemo, useState } from "react";
import { getBalanceSource } from "@/lib/data/financial-settings";
import { unlinkedCardBills } from "@/lib/card-bill-hint";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { useAccountScope } from "@/hooks/use-account-scope";
import { useAddIntent } from "@/hooks/use-add-intent";
import { useQueryFilter } from "@/hooks/use-query-filter";
import { AccountFilter } from "@/components/shared/account-filter";
import type { ActiveFilterChip } from "@/components/shared/active-filter-chips";
import { sortAccounts } from "@/lib/account-kinds";
import { billsForAccount } from "@/lib/wallet";

import { BillPaymentDialog } from "@/components/bills/bill-payment-dialog";
import { BillFilters } from "@/components/bills/bill-filters";
import { BillForm } from "@/components/bills/bill-form";
import { BillHistoryDialog } from "@/components/bills/bill-history-dialog";
import { BillTable } from "@/components/bills/bill-table";
import { InstallmentPlansContent } from "@/components/bills/installment-plans-content";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  ListErrorCard,
  ListLoadingCard,
  newId,
} from "@/components/shared/list-page";
import { DataTableCard } from "@/components/shared/data-table-card";
import { TablePagination } from "@/components/shared/table-pagination";
import {
  billsErrorMessage,
  CAN_FALLBACK_TO_BILL_MOCK,
  useBillsSource,
} from "@/hooks/use-bills-source";
import { usePagination } from "@/hooks/use-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  createRecurringBill,
  deleteRecurringBill,
  toggleRecurringBill,
  updateRecurringBill,
} from "@/lib/data/recurring-bills";
import { useAuth } from "@/components/providers/auth-provider";
import { BILL_DUE_STATE_LABEL, billDueState, billMatchesFilters, billSortValues, type BillDueState, type BillFilterValues, type BillSortColumn, type BillStatusFilter } from "@/lib/bill-filter";
import { billMonthRangeLabels, sortBillsByUrgency, summarizeBills } from "@/lib/bill-summary";
import { withBillPayment } from "@/lib/finance-calc";
import { formatCategory, formatCurrency } from "@/lib/format";
import { nextSort, sortRows, type SortState } from "@/lib/table-sort";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { notify } from "@/lib/notify";
import type { BillInput, RecurringBill } from "@/types/finance";
import { plural } from "@/lib/plural";

export function BillsContent() {
  const {
    mode,
    status,
    bills: allBills,
    setBills,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useBillsSource();
  // sample data → the shell shows the demo banner (one place, every page)
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringBill | null>(null);
  const [deleting, setDeleting] = useState<RecurringBill | null>(null);
  /** Bill whose active toggle is being written (row switch disabled). */
  const [togglingId, setTogglingId] = useState<string | null>(null);
  /** Bill occurrence awaiting the "paid" confirmation dialog. */
  const [paying, setPaying] = useState<{ bill: RecurringBill; dueDate: string } | null>(null);
  const [historyFor, setHistoryFor] = useState<RecurringBill | null>(null);
  // Search and filters are part of the URL, so Back and shared links restore them.
  const [search, setSearch] = useQueryFilter<string>("q", "");
  const [rawName, setName] = useQueryFilter<string>("name", "all");
  const [rawAmount, setAmount] = useQueryFilter<string>("amount", "all");
  const [rawCategory, setCategory] = useQueryFilter<string>("category", "all");
  const [rawDue, setDue] = useQueryFilter<string>("due", "all");
  const [rawFilter, setFilter] = useQueryFilter<BillStatusFilter>("filter", "all");
  const [sort, setSort] = useState<SortState<BillSortColumn>>({ column: "due", direction: "asc" });
  const filter = rawFilter === "active" || rawFilter === "paused" ? rawFilter : "all";

  // Only with the balance taken from accounts: a card bill that is not linked to its card is set aside twice.
  const [accountsMode, setAccountsMode] = useState(false);
  const [cardHintHidden, setCardHintHidden] = useState(() => { try { return typeof window !== "undefined" && window.localStorage.getItem("vaultessed:card-bill-hint") === "off"; } catch { return false; } });
  useEffect(() => {
    if (mode !== "real") return;
    let active = true;
    getBalanceSource().then(source => { if (active) setAccountsMode(source === "accounts"); }, () => undefined);
    return () => { active = false; };
  }, [mode]);
  const cardLooking = accountsMode && !cardHintHidden ? unlinkedCardBills(allBills) : [];
  // With an account picked in the filter (?account=) only its bills and plans show.
  const { accounts: knownAccounts } = useEntryAccounts(true);
  const [accountParam, setAccountParam] = useAccountScope();
  const scoped = accountParam !== "all" ? knownAccounts.find(a => a.id === accountParam) ?? null : null;
  const bills = scoped ? billsForAccount(allBills, scoped.id) : allBills;
  const now = useMemo(() => new Date(), []);
  const activeBills = bills.filter((bill) => bill.isActive);
  const names = [...new Set(bills.map(bill => bill.name))].sort((a, b) => a.localeCompare(b, "th"));
  const amounts = [...new Set(bills.map(bill => bill.amount))].sort((a, b) => a - b);
  const categories = [...new Set(bills.map(bill => bill.category))].sort((a, b) => formatCategory(a).localeCompare(formatCategory(b)));
  const dueStates = (Object.keys(BILL_DUE_STATE_LABEL) as BillDueState[]).filter(state => bills.some(bill => billDueState(bill, now) === state));
  // A value from the URL that no bill has any more falls back to "all", so the list never hides behind a filter the dropdown cannot show.
  const name = names.includes(rawName) ? rawName : "all";
  const amount = amounts.some(value => String(value) === rawAmount) ? rawAmount : "all";
  const category = categories.includes(rawCategory) ? rawCategory : "all";
  const due = dueStates.find(state => state === rawDue) ?? "all";
  const filters: BillFilterValues = { search, name, amount, category, due, status: filter };
  const filterChips: ActiveFilterChip[] = [
    ...(search.trim() ? [{ key: "search", label: `Search: ${search.trim()}`, onRemove: () => setSearch("") }] : []),
    ...(name !== "all" ? [{ key: "name", label: `Bill: ${name}`, onRemove: () => setName("all") }] : []),
    ...(amount !== "all" ? [{ key: "amount", label: `Amount: ${formatCurrency(Number(amount))}`, onRemove: () => setAmount("all") }] : []),
    ...(category !== "all" ? [{ key: "category", label: `Category: ${formatCategory(category)}`, onRemove: () => setCategory("all") }] : []),
    ...(due !== "all" ? [{ key: "due", label: BILL_DUE_STATE_LABEL[due], onRemove: () => setDue("all") }] : []),
    ...(filter !== "all" ? [{ key: "status", label: filter === "active" ? "Tracking on" : "Tracking paused", onRemove: () => setFilter("all") }] : []),
  ];
  const sorted = sortRows(sortBillsByUrgency(bills, now).filter(bill => billMatchesFilters(bill, filters, now)), sort, billSortValues(now));
  // Back to page 1 when the search, a filter, the account or the order changes.
  const pagination = usePagination(sorted, `${search}|${name}|${amount}|${category}|${due}|${filter}|${scoped?.id ?? "all"}|${sort.column}${sort.direction}`);
  const totals = summarizeBills(bills, now);
  const monthRange = billMonthRangeLabels(now);
  const accountFilter = knownAccounts.filter(a => !a.archivedAt).length >= 2
    ? <AccountFilter className="w-full sm:w-44" accounts={sortAccounts(knownAccounts)} value={scoped ? scoped.id : "all"} onChange={setAccountParam} />
    : null;

  function resetFilters() {
    setSearch("");
    setName("all");
    setAmount("all");
    setCategory("all");
    setDue("all");
    setFilter("all");
  }

  // ---------- CRUD (state changes only AFTER a successful request) ----------

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  // The mobile + button arrives as /bills?add=1.
  useAddIntent(openAddForm);

  function openEditForm(bill: RecurringBill) {
    setEditing(bill);
    setFormOpen(true);
  }

  async function handleSubmit(values: BillInput) {
    if (mode === "mock") {
      setBills((prev) =>
        editing
          ? prev.map((b) => (b.id === editing.id ? { ...b, ...values } : b))
          : [
              { ...values, id: newId("bill"), userId: MOCK_USER_ID },
              ...prev,
            ]
      );
      notify.success(
        editing ? "Bill updated (demo mode)" : "Bill added (demo mode)"
      );
      return;
    }

    try {
      if (editing) {
        const updated = await updateRecurringBill(editing.id, values);
        if (updated) {
          setBills((prev) =>
            prev.map((b) => (b.id === updated.id ? updated : b))
          );
        }
        notify.success("Changes saved");
      } else {
        const created = await createRecurringBill(values);
        setBills((prev) => [...prev, created]);
        notify.success("Recurring bill added");
      }
    } catch (error) {
      notify.error(billsErrorMessage(error));
      throw error; // let the form keep its entered values
    }
  }

  async function handleToggleActive(bill: RecurringBill, isActive: boolean) {
    if (togglingId) return; // one toggle write at a time

    if (mode === "mock") {
      setBills((prev) =>
        prev.map((b) => (b.id === bill.id ? { ...b, isActive } : b))
      );
      notify.success(isActive ? `Now tracking “${bill.name}” (demo mode)` : `Paused “${bill.name}” (demo mode)`);
      return;
    }

    setTogglingId(bill.id);
    try {
      const updated = await toggleRecurringBill(bill.id, isActive);
      setBills((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
      notify.success(
        isActive ? `Now tracking “${updated.name}”` : `Paused “${updated.name}”`
      );
    } catch (error) {
      notify.error(billsErrorMessage(error));
    } finally {
      setTogglingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;

    if (mode === "mock") {
      setBills((prev) => prev.filter((b) => b.id !== deleting.id));
      setDeleting(null);
      notify.success("Bill deleted (demo mode)");
      return;
    }

    try {
      await deleteRecurringBill(deleting.id);
      setBills((prev) => prev.filter((b) => b.id !== deleting.id));
      setDeleting(null);
      notify.success("Recurring bill deleted");
    } catch (error) {
      notify.error(billsErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

  return (
    <>
      <PageHeader
        title="Bills"
        description="Recurring bills and installment plans, soonest due first"
        action={
          <Button onClick={openAddForm}>
            <PlusIcon className="size-4" />
            Add recurring bill
          </Button>
        }
      />

      {cardLooking.length ? <div role="note" className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-container-md border bg-surface-card p-4 text-sm">
        <p className="min-w-0 flex-1">If {cardLooking.map(b => `“${b.name}”`).join(" ")} is a credit card payment, link it to the card in the bill’s edit form. Otherwise it is taken from safe to spend twice, because card debt already lowers your account total</p>
        <Button variant="outline" size="sm" onClick={() => { setCardHintHidden(true); try { window.localStorage.setItem("vaultessed:card-bill-hint", "off"); } catch { /* ignore */ } }}>Dismiss warning</Button>
      </div> : null}
      {status === "ready" && bills.length > 0 ? <div className="mb-5 space-y-4">
        <StatGrid>
          <StatCard label="Overdue" icon={<AlertCircleIcon />} value={<RollingCounter value={totals.overdue} />} hint={totals.overdue > 0 ? "Record these first" : "Nothing overdue"} />
          <StatCard label="Still to pay this month" icon={<CalendarClockIcon />} value={<RollingCounter value={totals.unpaidThisMonth} />} hint={`Due ${monthRange.unpaid} · tracking ${activeBills.length} of ${plural(bills.length, "bill")} · based on estimates`} />
          <StatCard label="Paid this month" icon={<CheckCircleIcon />} value={<RollingCounter value={totals.paidThisMonth} />} hint={`Due ${monthRange.paid} · monthly average ${formatCurrency(totals.averageMonthly)} (includes yearly and weekly bills)`} />
        </StatGrid>
      </div> : null}
      {/* One filter row under the summary. Without bills there is nothing to search, but an account with none still needs its way back. */}
      {status === "ready" && bills.length > 0 ? <BillFilters
        values={filters}
        onChange={{ search: setSearch, name: setName, amount: setAmount, category: setCategory, due: setDue, status: setFilter }}
        names={names}
        amounts={amounts}
        categories={categories}
        dueStates={dueStates}
        chips={filterChips}
        onReset={resetFilters}
        accountFilter={accountFilter}
      /> : accountFilter ? <div className="mb-4">{accountFilter}</div> : null}
      {status === "loading" ? (
        <ListLoadingCard rows={5} />
      ) : status === "error" ? (
        <ListErrorCard
          title="Could not load recurring bills"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_BILL_MOCK ? switchToMock : undefined}
        />
      ) : bills.length > 0 ? (
        <DataTableCard
          title="Bills"
          icon={<CalendarClockIcon />}
          summary={
            <>
              Tracking {activeBills.length} of {plural(bills.length, "bill")} · monthly average{" "}
              <span className="font-medium text-text-primary">
                {formatCurrency(totals.averageMonthly)}
              </span>
            </>
          }
        >
          <BillTable
            bills={pagination.rows}
            now={now}
            sort={sort}
            onSort={column => setSort(current => nextSort(current, column))}
            togglingId={togglingId}
            onEdit={openEditForm}
            onDelete={setDeleting}
            onToggleActive={handleToggleActive}
            onPay={(bill, dueDate) => setPaying({ bill, dueDate })}
            onHistory={setHistoryFor}
          />
          {sorted.length === 0 ? <EmptyState size="sm" variant="no-results" title="No bills match" description="Try a different search or filter" action={<Button variant="outline" onClick={resetFilters}>Clear filters</Button>} /> : null}
          <TablePagination pagination={pagination} />
        </DataTableCard>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              icon={<CalendarClockIcon className="size-6 text-text-secondary" aria-hidden="true" />}
              illustration={<EmptyBoxIllustration />}
              title="No recurring bills yet"
              description="Add bills you pay every month, such as rent or electricity, and you will be reminded before they are due"
              action={<Button variant="outline" onClick={openAddForm}>Add recurring bill</Button>}
            />
          </CardContent>
        </Card>
      )}

      <InstallmentPlansContent key={mode} demo={mode === "mock"} accountId={scoped?.id ?? null} />
      {paying ? <BillPaymentDialog key={paying.bill.id + paying.dueDate}
        bill={paying.bill} dueDate={paying.dueDate} demo={mode === "mock"}
        onClose={() => setPaying(null)} onSaved={paidAmount => {
          setBills(prev => prev.map(b => b.id === paying.bill.id ? withBillPayment(b, paying.dueDate, paidAmount) : b));
          notify.success(mode === "mock" ? "Marked as paid (demo mode)" : "Marked as paid");
        }} /> : null}

      {historyFor ? (
        <BillHistoryDialog
          key={historyFor.id}
          bill={historyFor}
          demo={mode === "mock"}
          onOpenChange={(next) => {
            if (!next) setHistoryFor(null);
          }}
        />
      ) : null}

      {formOpen && <BillForm
        key={editing?.id ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        bill={editing}
        onSubmit={handleSubmit}
      />}

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="Delete recurring bill"
        description={
          deleting
            ? `Delete “${deleting.name}” at ${formatCurrency(deleting.amount)} per payment? This cannot be undone`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
