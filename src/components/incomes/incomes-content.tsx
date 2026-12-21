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
import { DEMO_INCOME_DAY } from "@/lib/demo-finance";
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
import { ACCOUNT_FILTER_NONE, matchesAccountFilter, sortAccounts } from "@/lib/account-kinds";
import { TransactionDrawer } from "@/components/shared/transaction-drawer";
import { analysisForNewEntry, incomeCategory, isInternalTransfer, isRefund } from "@/lib/transaction-analysis";
import { getFinancialSettings } from "@/lib/data/financial-settings";
import { currentCycleMonthStart, formatCycleRangeLabel, getPaydayCycleRange, isDateInCycle, type PaydayCycleRange } from "@/lib/payday-cycle";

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
import {
  createIncome,
} from "@/lib/data/incomes";
import { downloadCsv, incomesCsv } from "@/lib/csv-export";
import { useAuth } from "@/components/providers/auth-provider";
import { recentMonthOptions, sortIncomesByDateDesc, toBangkokISODate } from "@/lib/finance-calc";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { notify } from "@/lib/notify";
import type { Income, IncomeInput } from "@/types/finance";

type ListFilters = { typeFilter: string; monthFilter: string; cycle: PaydayCycleRange | null; search: string; accountFilter: string };

function incomeMatchesFilters(income: Income, { typeFilter, monthFilter, cycle, search, accountFilter }: ListFilters) {
  const query = search.trim().toLowerCase();
  const inDateScope = cycle && monthFilter !== "all"
    ? isDateInCycle(income.incomeDate, cycle)
    : monthFilter === "all" || income.incomeDate.slice(0, 7) === monthFilter.slice(0, 7);
  return (
    (!query || `${income.note ?? ""} ${income.statementOrigin?.description ?? ""}`.toLowerCase().includes(query)) &&
    (typeFilter === "all" || incomeCategory(income) === typeFilter) &&
    matchesAccountFilter(income, accountFilter) &&
    inDateScope
  );
}

const INCOME_SORT_VALUES: Record<IncomeSortColumn, (income: Income) => string | number> = {
  date: income => income.incomeDate,
  detail: income => incomeDetail(income) ?? "",
  category: income => incomeCategory(income),
  amount: income => income.amount,
};

export function IncomesContent({ initialAddOpen = false }: { initialAddOpen?: boolean }) {
  const router = useRouter();
  const {
    mode,
    status,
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
  const [incomeDay, setIncomeDay] = useState<number | null>(mode === "mock" ? DEMO_INCOME_DAY : null);
  const effectiveIncomeDay = mode === "mock" ? DEMO_INCOME_DAY : incomeDay;
  useEffect(() => {
    if (mode === "mock") return;
    let active = true;
    getFinancialSettings().then(s => s?.incomeDay ?? null, () => null).then(day => { if (active) setIncomeDay(day); });
    return () => { active = false; };
  }, [mode]);
  // The same month list and "YYYY-MM-01" format as /expenses. Default: current payday cycle; "ทุกเดือน" is ?month=all.
  const monthOptions = useMemo(() => recentMonthOptions(new Date(), { back: 11, ahead: 1 }), []);
  const currentMonth = useMemo(
    () => currentCycleMonthStart(toBangkokISODate(new Date()), effectiveIncomeDay),
    [effectiveIncomeDay]
  );
  const [rawMonth, setMonthFilter] = useQueryFilter<string>("month", currentMonth);
  // An older link may carry "YYYY-MM"; read it as that month's first day.
  const monthFilter = /^\d{4}-\d{2}$/.test(rawMonth) ? `${rawMonth}-01` : rawMonth;
  const cycle = useMemo(
    () =>
      monthFilter !== "all" && effectiveIncomeDay != null && effectiveIncomeDay > 1
        ? getPaydayCycleRange(Number(monthFilter.slice(0, 4)), Number(monthFilter.slice(5, 7)), effectiveIncomeDay)
        : null,
    [monthFilter, effectiveIncomeDay]
  );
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

  const filters: ListFilters = { typeFilter, monthFilter, cycle, search, accountFilter };
  const filtered = useMemo(() => {
    const matching = sortIncomesByDateDesc(incomes.filter(income => incomeMatchesFilters(income, { typeFilter, monthFilter, cycle, search, accountFilter })));
    return sortRows(matching, sort, INCOME_SORT_VALUES);
  }, [incomes, typeFilter, monthFilter, cycle, search, accountFilter, sort]);

  const filteredTotal = filtered.reduce((sum, income) => sum + income.amount, 0);
  const hasTransfersOrRefunds = filtered.some(income => isInternalTransfer(income) || isRefund(income));
  const pagination = usePagination(filtered, `${typeFilter}|${monthFilter}|${search}|${accountFilter}|${sort.column}${sort.direction}|${savedId}|${savedRevision}`, filtered.findIndex(row => row.id === savedId));

  const filterChips: ActiveFilterChip[] = [
    ...(typeFilter !== "all" ? [{ key: "type", label: `ประเภท: ${typeFilter}`, onRemove: () => { setTypeFilter("all"); } }] : []),
    ...(accountFilter !== "all" ? [{ key: "account", label: `บัญชี: ${accountFilter === ACCOUNT_FILTER_NONE ? "ยังไม่ระบุบัญชี" : allAccounts.find(a => a.id === accountFilter)?.name ?? "บัญชีนี้"}`, onRemove: () => { setAccountFilter("all"); } }] : []),
    ...(search.trim() !== "" ? [{ key: "search", label: `ค้นหา: ${search.trim()}`, onRemove: () => { setSearch(""); } }] : []),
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
    const savedMonth = `${date.slice(0, 7)}-01`;
    if (savedMonth !== currentMonth) setMonthFilter(monthOptions.includes(savedMonth) ? savedMonth : "all");
    setSavedId(id); setSavedRevision(n => n + 1);
  }

  /** Adding only: an existing row is opened in the drawer, which edits, deletes and categorises it. */
  async function handleSubmit(values: IncomeInput) {
    if (mode === "mock") {
      const mockId = newId("inc");
      setIncomes((prev) => [{ ...withDemoAccount(values), source: "web", id: mockId, userId: MOCK_USER_ID, createdAt: new Date().toISOString() }, ...prev]);
      revealSaved(mockId, values.incomeDate);
      notify.success("เพิ่มรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }
    try {
      const createdRow = await createIncome(values);
      const created = { ...createdRow, analysis: createdRow.analysis ?? analysisForNewEntry(allAccounts.find(a => a.id === values.accountId)) };
      setIncomes((prev) => [created, ...prev]);
      revealSaved(created.id, created.incomeDate);
      notify.success("เพิ่มรายรับเรียบร้อย");
    } catch (error) {
      throw new Error(incomesErrorMessage(error)); // form keeps values and shows inline error
    }
  }

  // ---------- Render ----------

  return (
    <>
      <PageHeader
        title="รายการ"
        description="ดู เพิ่ม และแก้ไขรายการรายรับทั้งหมด"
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
              ส่งออก CSV
            </Button>
            <Button variant="outline" onClick={openAddForm}>
              <PlusIcon className="size-4" />
              บันทึกเงินสด
            </Button>
          </div>
        }
      />


      {cycle ? <p className="mb-3 text-sm text-text-secondary">รอบ {formatCycleRangeLabel(cycle)}</p> : null}
      <IncomeFilters
        search={search}
        onSearchChange={value => { setSearch(value); }}
        incomeType={typeFilter}
        onTypeChange={value => { setTypeFilter(value); }}
        month={monthFilter}
        onMonthChange={value => { setMonthFilter(value); }}
        monthOptions={monthOptions}
        onReset={resetFilters}
        chips={filterChips}
        accountFilter={<AccountFilter className="w-full sm:w-44" accounts={sortAccounts(allAccounts)} value={accountFilter} onChange={value => { setAccountFilter(value); }} />}
      />
      {status === "loading" ? (
        <ListLoadingCard rows={6} />
      ) : status === "error" ? (
        <ListErrorCard
          title="โหลดรายรับไม่สำเร็จ"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_INCOME_MOCK ? switchToMock : undefined}
        />
      ) : filtered.length > 0 ? (
        <DataTableCard
          title="รายรับ"
          icon={<ArrowDownLeftIcon />}
          summary={
            <>
              พบ {filtered.length} รายการ · เงินเข้ารวมตามรายการ{" "}
              <span className="font-bold text-feedback-success-foreground">
                <RollingCounter value={filteredTotal} />
              </span>
              {hasTransfersOrRefunds ? " · รวมเงินโอน/เงินคืน" : null}
            </>
          }
        >
          <IncomeTable
            incomes={pagination.rows}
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
              title={hasActiveFilters ? "ไม่พบรายการที่ตรงกับเงื่อนไข" : "ยังไม่มีรายรับ"}
              description={hasActiveFilters ? "ลองปรับตัวกรองใหม่" : "บันทึกรายการแรก หรือนำเข้าจาก Statement"}
              action={
                hasActiveFilters ? (
                  <Button variant="outline" onClick={resetFilters}>
                    ล้างตัวกรอง
                  </Button>
                ) : (
                  <Button variant="outline" onClick={openAddForm}>บันทึกเงินสดรับ</Button>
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
