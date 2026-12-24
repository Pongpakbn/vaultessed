"use client";

// /incomes page data + interactions.
//
// Data source comes from useIncomesSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-incomes-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation. Failures keep the previous list and surface a
// readable Thai error; successes show a brief confirmation toast.

import { withDemoAccount } from "@/lib/demo-accounts";
import { useDemoMode } from "@/components/layout/demo-mode";
import { DownloadIcon, PlusIcon } from "@pongpakbn/icons";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { EmptyBoxIllustration, NoResultsIllustration } from "@pongpakbn/illustrations";
import { ArrowDownLeftIcon } from "@/components/shared/app-icons";
import { useEffect, useMemo, useState } from "react";
import { useQueryFilter } from "@/hooks/use-query-filter";
import { useAccountScope } from "@/hooks/use-account-scope";
import { useRouter } from "next/navigation";
import { AccountFilter } from "@/components/shared/account-filter";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { useIncomeDay } from "@/hooks/use-income-day";
import { useNewestMonth } from "@/hooks/use-newest-month";
import { financeKeys } from "@/lib/finance-queries";
import { ACCOUNT_FILTER_NONE, matchesAccountFilter, sortAccounts } from "@/lib/account-kinds";
import { TransactionDrawer } from "@/components/shared/transaction-drawer";
import { analysisForNewEntry, incomeCategory, isInternalTransfer, isRefund } from "@/lib/transaction-analysis";
import { currentCycleMonthStart, effectiveCycleDateForIncome, formatCycleRangeLabel, getPaydayCycleRange, isIncomeInCycle, type PaydayCycleRange } from "@/lib/payday-cycle";

import { EmptyState } from "@/components/shared/empty-state";
import { IncomeFilters } from "@/components/incomes/income-filters";
import { IncomeForm } from "@/components/incomes/income-form";
import type { ActiveFilterChip } from "@/components/shared/active-filter-chips";
import { IncomeTable, incomeDetail, type IncomeSortColumn } from "@/components/incomes/income-table";
import { nextSort, sortRows, type SortState } from "@/lib/table-sort";
import { PageHeader } from "@/components/layout/page-header";
import { SectionNavigation } from "@/components/layout/section-navigation";
import {
  ListErrorCard,
  ListLoadingCard,
  NewestMonthNote,
  newId,
} from "@/components/shared/list-page";
import { DataTableCard } from "@/components/shared/data-table-card";
import { TablePagination } from "@/components/shared/table-pagination";
import {
  CAN_FALLBACK_TO_INCOME_MOCK,
  incomesErrorMessage,
  useIncomesSource,
} from "@/hooks/use-incomes-source";
import { usePagination } from "@/hooks/use-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { createIncome, getIncomes } from "@/lib/data/incomes";
import { downloadCsv, incomesCsv } from "@/lib/csv-export";
import { useAuth } from "@/components/providers/auth-provider";
import { recentMonthOptions, sortIncomesByDateDesc, toBangkokISODate } from "@/lib/finance-calc";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { notify } from "@/lib/notify";
import type { Income, IncomeInput } from "@/types/finance";
import { formatCategory } from "@/lib/format";
import { plural } from "@/lib/plural";

type ListFilters = { typeFilter: string; monthFilter: string; cycle: PaydayCycleRange | null; incomeDay: number | null; search: string; accountFilter: string };

const incomeInMonth = (income: Income, month: string, cycle: PaydayCycleRange | null, incomeDay: number | null) =>
  month === "all" || (cycle ? isIncomeInCycle(income, cycle, incomeDay) : income.incomeDate.slice(0, 7) === month.slice(0, 7));

function incomeMatchesFilters(income: Income, { typeFilter, monthFilter, cycle, incomeDay, search, accountFilter }: ListFilters) {
  const query = search.trim().toLowerCase();
  return (
    (!query || `${income.note ?? ""} ${income.statementOrigin?.description ?? ""}`.toLowerCase().includes(query)) &&
    (typeFilter === "all" || incomeCategory(income) === typeFilter) &&
    matchesAccountFilter(income, accountFilter) &&
    incomeInMonth(income, monthFilter, cycle, incomeDay)
  );
}

const INCOME_SORT_VALUES: Record<IncomeSortColumn, (income: Income) => string | number> = {
  date: income => income.incomeDate,
  detail: income => incomeDetail(income) ?? "",
  category: income => formatCategory(incomeCategory(income)),
  amount: income => income.amount,
};

export function IncomesContent({ initialAddOpen = false }: { initialAddOpen?: boolean }) {
  const router = useRouter();
  const {
    mode,
    status: loadStatus,
    incomes,
    setIncomes,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useIncomesSource();
  // sample data → the shell shows the demo banner (one place, every page)
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);

  const [typeFilter, setTypeFilter] = useQueryFilter<string>("type", "all");
  const [search, setSearch] = useQueryFilter<string>("q", "");
  const { accounts: allAccounts } = useEntryAccounts(true);
  const [accountFilter, setAccountFilter] = useAccountScope();
  const { incomeDay, ready: incomeDayReady } = useIncomeDay(mode === "mock");
  // The payday decides which rows belong to the month, so the list waits for it instead of drawing twice.
  const monthStatus = loadStatus === "ready" && !incomeDayReady ? "loading" : loadStatus;
  // The same month list and "YYYY-MM-01" format as /expenses. Default: current payday cycle; "All months" is ?month=all.
  const monthOptions = useMemo(() => recentMonthOptions(new Date(), { back: 11, ahead: 1 }), []);
  const currentMonth = useMemo(
    () => currentCycleMonthStart(toBangkokISODate(new Date()), incomeDay),
    [incomeDay]
  );
  const [rawMonth, setMonthFilter] = useQueryFilter<string>("month", currentMonth);
  // An older link may carry "YYYY-MM"; read it as that month's first day.
  const monthFilter = /^\d{4}-\d{2}$/.test(rawMonth) ? `${rawMonth}-01` : rawMonth;
  const cycle = useMemo(
    () =>
      monthFilter !== "all" && incomeDay != null && incomeDay > 1
        ? getPaydayCycleRange(Number(monthFilter.slice(0, 4)), Number(monthFilter.slice(5, 7)), incomeDay)
        : null,
    [monthFilter, incomeDay]
  );
  // The same as /expenses: an empty current month opens the newest month that has rows.
  const newestMonth = useNewestMonth({
    monthEmpty: mode === "real" && monthStatus === "ready" && !incomes.some(row => incomeInMonth(row, monthFilter, cycle, incomeDay)),
    currentMonth, months: monthOptions, incomeDay, setMonth: setMonthFilter,
    queryKey: financeKeys.incomes, queryFn: () => getIncomes(), dateOf: (row: Income) => effectiveCycleDateForIncome(row, incomeDay),
  });
  const status = monthStatus === "ready" ? newestMonth.status : monthStatus;
  const [savedId, setSavedId] = useState("");
  const [savedRevision, setSavedRevision] = useState(0);
  const [formOpen, setFormOpen] = useState(initialAddOpen);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortState<IncomeSortColumn>>({ column: "date", direction: "desc" });
  const detail = incomes.find(row => row.id === detailId);
  useEffect(() => {
    if (!initialAddOpen) return;
    // Consume a quick-add navigation, including another visit to this same page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFormOpen(true);
    const query = new URLSearchParams(window.location.search);
    query.delete("add");
    router.replace(`/incomes${query.size ? `?${query}` : ""}`, { scroll: false });
  }, [initialAddOpen, router]);

  const hasActiveFilters = accountFilter !== "all" || typeFilter !== "all" || monthFilter !== currentMonth || search.trim() !== "";

  // ---------- Filtering (view only) ----------

  const filters: ListFilters = { typeFilter, monthFilter, cycle, incomeDay, search, accountFilter };
  const filtered = useMemo(() => {
    const matching = sortIncomesByDateDesc(incomes.filter(income => incomeMatchesFilters(income, { typeFilter, monthFilter, cycle, incomeDay, search, accountFilter })));
    return sortRows(matching, sort, INCOME_SORT_VALUES);
  }, [incomes, typeFilter, monthFilter, cycle, incomeDay, search, accountFilter, sort]);

  const filteredTotal = filtered.reduce((sum, income) => sum + income.amount, 0);
  const hasTransfersOrRefunds = filtered.some(income => isInternalTransfer(income) || isRefund(income));
  const pagination = usePagination(filtered, `${typeFilter}|${monthFilter}|${search}|${accountFilter}|${sort.column}${sort.direction}|${savedId}|${savedRevision}`, filtered.findIndex(row => row.id === savedId));

  const filterChips: ActiveFilterChip[] = [
    ...(typeFilter !== "all" ? [{ key: "type", label: `Type: ${formatCategory(typeFilter)}`, onRemove: () => { setTypeFilter("all"); } }] : []),
    ...(accountFilter !== "all" ? [{ key: "account", label: `Account: ${accountFilter === ACCOUNT_FILTER_NONE ? "No account" : allAccounts.find(a => a.id === accountFilter)?.name ?? "This account"}`, onRemove: () => { setAccountFilter("all"); } }] : []),
    ...(search.trim() !== "" ? [{ key: "search", label: `Search: ${search.trim()}`, onRemove: () => { setSearch(""); } }] : []),
  ];

  function resetFilters() {
    setSearch("");
    setTypeFilter("all");
    setAccountFilter("all");
    setMonthFilter(currentMonth);
  }

  // ---------- CRUD (state changes only AFTER a successful request) ----------

  function openAddForm() {
    setFormOpen(true);
  }

  /** Clear the filters (unless an edited row still matches them) and land on the saved row's month, so the row is on screen. */
  function revealSaved(id: string, date: string, editedRow?: Income) {
    // An edit that still passes the filters stays where it is, so a search or filter is not thrown away.
    if (editedRow && incomeMatchesFilters(editedRow, filters)) {
      setSavedId(id); setSavedRevision(n => n + 1);
      return;
    }
    resetFilters();
    const savedMonth = currentCycleMonthStart(date, incomeDay);
    if (savedMonth !== currentMonth) setMonthFilter(monthOptions.includes(savedMonth) ? savedMonth : "all");
    setSavedId(id); setSavedRevision(n => n + 1);
  }

  /** Adding only: an existing row is opened in the drawer, which edits, deletes and categorises it. */
  async function handleSubmit(values: IncomeInput) {
    if (mode === "mock") {
      const mockId = newId("inc");
      setIncomes((prev) => [{ ...withDemoAccount(values), source: "web", id: mockId, userId: MOCK_USER_ID, createdAt: new Date().toISOString() }, ...prev]);
      revealSaved(mockId, effectiveCycleDateForIncome(values, incomeDay));
      notify.success("Entry added (demo mode)");
      return;
    }
    try {
      const createdRow = await createIncome(values);
      const created = { ...createdRow, analysis: createdRow.analysis ?? analysisForNewEntry(allAccounts.find(a => a.id === values.accountId)) };
      setIncomes((prev) => [created, ...prev]);
      revealSaved(created.id, effectiveCycleDateForIncome(created, incomeDay));
      notify.success("Income added");
    } catch (error) {
      throw new Error(incomesErrorMessage(error)); // form keeps values and shows inline error
    }
  }

  // ---------- Render ----------

  return (
    <>
      <PageHeader
        title="Transactions"
        description="View, add and edit all your income"
        tabs={<SectionNavigation />}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  `incomes-${monthFilter.slice(0, 7)}.csv`,
                  incomesCsv(filtered)
                )
              }
              disabled={status !== "ready" || filtered.length === 0}
            >
              <DownloadIcon className="size-4" />
              Export CSV
            </Button>
            <Button variant="outline" onClick={openAddForm}>
              <PlusIcon className="size-4" />
              Add cash entry
            </Button>
          </div>
        }
      />


      {cycle ? <p className="mb-3 text-sm text-text-secondary">Cycle {formatCycleRangeLabel(cycle)}</p> : null}
      {newestMonth.movedTo === monthFilter ? <NewestMonthNote month={monthFilter} /> : null}
      <IncomeFilters
        search={search}
        onSearchChange={value => { setSearch(value); }}
        incomeType={typeFilter}
        onTypeChange={value => { setTypeFilter(value); }}
        month={monthFilter}
        onMonthChange={newestMonth.pickMonth}
        monthOptions={monthOptions}
        onReset={resetFilters}
        chips={filterChips}
        accountFilter={<AccountFilter className="w-full sm:w-44" accounts={sortAccounts(allAccounts)} value={accountFilter} onChange={value => { setAccountFilter(value); }} />}
      />
      {status === "loading" ? (
        <ListLoadingCard rows={6} />
      ) : status === "error" ? (
        <ListErrorCard
          title="Could not load income"
          description={newestMonth.error ? incomesErrorMessage(newestMonth.error) : loadError}
          onRetry={newestMonth.error ? newestMonth.retry : retryLoad}
          onUseMock={CAN_FALLBACK_TO_INCOME_MOCK ? switchToMock : undefined}
        />
      ) : filtered.length > 0 ? (
        <DataTableCard
          title="Income"
          icon={<ArrowDownLeftIcon />}
          summary={
            <>
              {plural(filtered.length, "entry", "entries")} · total money in{" "}
              <span className="font-bold text-feedback-success-foreground">
                <RollingCounter value={filteredTotal} />
              </span>
              {hasTransfersOrRefunds ? " · includes transfers/refunds" : null}
            </>
          }
        >
          <IncomeTable
            incomes={pagination.rows}
            incomeDay={incomeDay}
            onView={row => setDetailId(row.id)}
            sort={sort}
            onSort={column => setSort(current => nextSort(current, column))}
          />
          <TablePagination pagination={pagination} />
        </DataTableCard>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              variant={hasActiveFilters ? "no-results" : "first-use"}
              illustration={hasActiveFilters ? <NoResultsIllustration /> : <EmptyBoxIllustration />}
              icon={hasActiveFilters ? undefined : <ArrowDownLeftIcon className="size-6 text-text-secondary" aria-hidden="true" />}
              title={hasActiveFilters ? "No matching entries" : "No income yet"}
              description={hasActiveFilters ? "Try a different filter" : "Add your first entry, or import a statement"}
              action={
                hasActiveFilters ? (
                  <Button variant="outline" onClick={resetFilters}>
                    Clear filters
                  </Button>
                ) : (
                  <Button variant="outline" onClick={openAddForm}>Add cash income</Button>
                )
              }
            />
          </CardContent>
        </Card>
      )}

      {formOpen && <IncomeForm
        key="new"
        open={formOpen}
        onOpenChange={setFormOpen}
        income={null}
        onSubmit={handleSubmit}
      />}

      {detail && <TransactionDrawer
        key={detail.id}
        row={detail}
        demo={mode === "mock"}
        onClose={() => setDetailId(null)}
        onChanged={() => { setSavedId(detail.id); setSavedRevision(n => n + 1); retryLoad(); }}
      />}
    </>
  );
}
