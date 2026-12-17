"use client";

// /incomes page data + interactions.
//
// Data source comes from useIncomesSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-incomes-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation. Failures keep the previous list and surface a
// readable Thai error; successes show a brief confirmation toast.

import { applyDemoEdit, withDemoAccount } from "@/lib/demo-accounts";
import { saveTransactionAnalysis } from "@/lib/data/transaction-analysis";
import { useDemoMode } from "@/components/layout/demo-mode";
import Link from "next/link";
import { DownloadIcon, PlusIcon, UploadIcon } from "@pongpakbn/icons";
import { EmptyBoxIllustration, NoResultsIllustration } from "@pongpakbn/illustrations";
import { ArrowDownLeftIcon } from "@/components/shared/app-icons";
import { useEffect, useMemo, useState } from "react";
import { useQueryFilter } from "@/hooks/use-query-filter";
import { useAccountScope } from "@/hooks/use-account-scope";
import { useRouter } from "next/navigation";
import { BulkAccountPanel } from "@/components/shared/bulk-account-panel";
import { AccountFilter } from "@/components/shared/account-filter";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { ACCOUNT_FILTER_NONE, matchesAccountFilter, sortAccounts } from "@/lib/account-kinds";
import { BulkCategoryPanel, canBulkCategorize } from "@/components/shared/bulk-category-panel";
import { TransactionDetailDialog } from "@/components/shared/transaction-detail-dialog";
import { TransactionAnalysisDialog } from "@/components/shared/transaction-analysis-dialog";
import { analysisForNewEntry, incomeCategory } from "@/lib/transaction-analysis";
import { isStatementRecord } from "@/lib/statement-record";

import { EmptyState } from "@/components/shared/empty-state";
import { IncomeFilters } from "@/components/incomes/income-filters";
import { IncomeForm } from "@/components/incomes/income-form";
import type { ActiveFilterChip } from "@/components/shared/active-filter-chips";
import { IncomeTable, incomeDetail, type IncomeSortColumn } from "@/components/incomes/income-table";
import { focusListHeadingAfterDelete } from "@/lib/focus";
import { nextSort, sortRows, type SortState } from "@/lib/table-sort";
import { PageHeader } from "@/components/layout/page-header";
import { SectionNavigation } from "@/components/layout/section-navigation";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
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
  deleteIncome,
  updateIncome,
} from "@/lib/data/incomes";
import { downloadCsv, incomesCsv } from "@/lib/csv-export";
import { useAuth } from "@/components/providers/auth-provider";
import { recentMonthOptions, sortIncomesByDateDesc } from "@/lib/finance-calc";
import { formatCurrency, formatMonthLabel } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { notify } from "@/lib/notify";
import type { Income, IncomeInput } from "@/types/finance";

type ListFilters = { typeFilter: string; monthFilter: string; search: string; accountFilter: string };

function incomeMatchesFilters(income: Income, { typeFilter, monthFilter, search, accountFilter }: ListFilters) {
  const query = search.trim().toLowerCase();
  return (
    (!query || `${income.note ?? ""} ${income.statementOrigin?.description ?? ""}`.toLowerCase().includes(query)) &&
    (typeFilter === "all" || incomeCategory(income) === typeFilter) &&
    matchesAccountFilter(income, accountFilter) &&
    (monthFilter === "all" || income.incomeDate.slice(0, 7) === monthFilter.slice(0, 7))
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
  const pickableAccounts = allAccounts.filter(a => !a.archivedAt);
  // The same month list and "YYYY-MM-01" format as /expenses. Default: this month; "ทุกเดือน" is ?month=all.
  const monthOptions = useMemo(() => recentMonthOptions(new Date(), { back: 11, ahead: 0 }), []);
  const currentMonth = monthOptions[0];
  const [rawMonth, setMonthFilter] = useQueryFilter<string>("month", currentMonth);
  // An older link may carry "YYYY-MM"; read it as that month's first day.
  const monthFilter = /^\d{4}-\d{2}$/.test(rawMonth) ? `${rawMonth}-01` : rawMonth;
  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const [savedId, setSavedId] = useState("");
  const [savedRevision, setSavedRevision] = useState(0);
  const [formOpen, setFormOpen] = useState(initialAddOpen);
  const [editing, setEditing] = useState<Income | null>(null);
  const [analyzing, setAnalyzing] = useState<Income | null>(null);
  const [deleting, setDeleting] = useState<Income | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortState<IncomeSortColumn>>({ column: "date", direction: "desc" });
  const detail = incomes.find(row => row.id === detailId);
  useEffect(() => {
    if (!initialAddOpen) return;
    // Consume a quick-add navigation, including another visit to this same page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEditing(null);
    setFormOpen(true);
    const query = new URLSearchParams(window.location.search);
    query.delete("add");
    router.replace(`/incomes${query.size ? `?${query}` : ""}`, { scroll: false });
  }, [initialAddOpen, router]);

  const hasActiveFilters = accountFilter !== "all" || typeFilter !== "all" || monthFilter !== currentMonth || search.trim() !== "";

  // ---------- Filtering (view only) ----------

  const filters: ListFilters = { typeFilter, monthFilter, search, accountFilter };
  const filtered = useMemo(() => {
    const matching = sortIncomesByDateDesc(incomes.filter(income => incomeMatchesFilters(income, { typeFilter, monthFilter, search, accountFilter })));
    return sortRows(matching, sort, INCOME_SORT_VALUES);
  }, [incomes, typeFilter, monthFilter, search, accountFilter, sort]);

  const filteredTotal = filtered.reduce((sum, income) => sum + income.amount, 0);
  const pagination = usePagination(filtered, `${typeFilter}|${monthFilter}|${search}|${accountFilter}|${sort.column}${sort.direction}|${savedId}|${savedRevision}`, filtered.findIndex(row => row.id === savedId));

  const selectionKey = [typeFilter, monthFilter, search, accountFilter].join("|");
  const selectedIds = selection.key === selectionKey ? selection.ids.filter(id => filtered.some(row => row.id === id && canBulkCategorize(row))) : [];
  function selectIds(ids: string[]) { setSelection({ key: selectionKey, ids }); }
  function toggleSelection(id: string) { selectIds(selectedIds.includes(id) ? selectedIds.filter(value => value !== id) : [...selectedIds, id].slice(0, 500)); }

  const filterChips: ActiveFilterChip[] = [
    ...(monthFilter !== currentMonth ? [{ key: "month", label: `เดือน: ${monthFilter === "all" ? "ทุกเดือน" : formatMonthLabel(monthFilter.slice(0, 7))}`, onRemove: () => { setSelection({ key: "", ids: [] }); setMonthFilter(currentMonth); } }] : []),
    ...(typeFilter !== "all" ? [{ key: "type", label: `ประเภท: ${typeFilter}`, onRemove: () => { setSelection({ key: "", ids: [] }); setTypeFilter("all"); } }] : []),
    ...(accountFilter !== "all" ? [{ key: "account", label: `บัญชี: ${accountFilter === ACCOUNT_FILTER_NONE ? "ยังไม่ระบุบัญชี" : allAccounts.find(a => a.id === accountFilter)?.name ?? "บัญชีนี้"}`, onRemove: () => { setSelection({ key: "", ids: [] }); setAccountFilter("all"); } }] : []),
    ...(search.trim() !== "" ? [{ key: "search", label: `ค้นหา: ${search.trim()}`, onRemove: () => { setSelection({ key: "", ids: [] }); setSearch(""); } }] : []),
  ];

  function resetFilters() {
    setSearch("");
    setSelection({ key: "", ids: [] });
    setTypeFilter("all");
    setAccountFilter("all");
    setMonthFilter(currentMonth);
  }

  // ---------- CRUD (state changes only AFTER a successful request) ----------

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(income: Income) {
    if (isStatementRecord(income)) return;
    setEditing(income);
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

  async function handleSubmit(values: IncomeInput) {
    if (mode === "mock") {
      const mockId = editing?.id ?? newId("inc");
      setIncomes((prev) =>
        editing
          ? prev.map((i) => (i.id === editing.id ? applyDemoEdit(i, values) : i))
          : [
              {
                ...withDemoAccount(values),
                source: "web",
                id: mockId,
                userId: MOCK_USER_ID,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ]
      );
      revealSaved(mockId, values.incomeDate, editing ? applyDemoEdit(editing, values) : undefined);
      notify.success(editing ? "แก้ไขรายการแล้ว (โหมดตัวอย่าง)" : "เพิ่มรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      if (editing) {
        const { accountId: nextAccountId, ...changes } = values;
        const updated = await updateIncome(editing.id, changes);
        if (updated) {
          setIncomes((prev) =>
            prev.map((i) => (i.id === updated.id ? { ...updated, analysis: i.analysis } : i))
          );
        }
        // The saved analysis can override the category column. When it does, keep it in step with the form, otherwise the
        // list (which shows the override) would not change after the user edits the category.
        const nextCategory = editing.analysis?.category != null ? values.incomeType : editing.analysis?.category ?? null;
        const categoryChanged = nextCategory !== (editing.analysis?.category ?? null);
        if (nextAccountId !== undefined || categoryChanged) {
          // The account lives in the analysis block, so it is saved there, keeping the row's cut-off treatment.
          await saveTransactionAnalysis("income", editing.id, nextCategory, nextAccountId !== undefined ? nextAccountId : editing.analysis?.accountId ?? null, editing.analysis?.balanceTreatment ?? null);
          retryLoad();
        }
        const editedAnalysis = editing.analysis ? { ...editing.analysis, category: nextCategory, accountId: nextAccountId !== undefined ? nextAccountId : editing.analysis.accountId } : undefined;
        revealSaved(editing.id, values.incomeDate, { ...editing, ...changes, analysis: editedAnalysis });
        notify.success("บันทึกการแก้ไขเรียบร้อย");
      } else {
        const createdRow = await createIncome(values);
        const created = { ...createdRow, analysis: createdRow.analysis ?? analysisForNewEntry(allAccounts.find(a => a.id === values.accountId)) };
        setIncomes((prev) => [created, ...prev]);
        revealSaved(created.id, created.incomeDate);
        notify.success("เพิ่มรายรับเรียบร้อย");
      }
    } catch (error) {
      throw new Error(incomesErrorMessage(error)); // confirmation keeps values and shows inline error
    }
  }

  async function confirmDelete() {
    if (!deleting) return;

    if (mode === "mock") {
      setIncomes((prev) => prev.filter((i) => i.id !== deleting.id));
      setDeleting(null);
      focusListHeadingAfterDelete();
      notify.success("ลบรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      await deleteIncome(deleting.id);
      setIncomes((prev) => prev.filter((i) => i.id !== deleting.id));
      setDeleting(null);
      focusListHeadingAfterDelete();
      notify.success("ลบรายรับเรียบร้อย");
    } catch (error) {
      notify.error(incomesErrorMessage(error));
      throw error; // dialog stays open on failure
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
            <Button render={<Link href="/statements" />}>
              <UploadIcon className="size-4" />
              นำเข้า Statement
            </Button>
          </div>
        }
      />


      <IncomeFilters
        search={search}
        onSearchChange={value => { setSelection({ key: "", ids: [] }); setSearch(value); }}
        incomeType={typeFilter}
        onTypeChange={value => { setSelection({ key: "", ids: [] }); setTypeFilter(value); }}
        month={monthFilter}
        onMonthChange={value => { setSelection({ key: "", ids: [] }); setMonthFilter(value); }}
        monthOptions={monthOptions}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
        chips={filterChips}
        accountFilter={<AccountFilter className="w-full sm:w-44" accounts={sortAccounts(allAccounts)} value={accountFilter} onChange={value => { setSelection({ key: "", ids: [] }); setAccountFilter(value); }} />}
      />
      {/* Row checkboxes are hidden in sample mode, so the bulk panels would have nothing to act on. */}
      {status === "ready" && mode === "real" && <div className="mb-4">
        <BulkAccountPanel direction="income" rows={filtered} selected={selectedIds} onSelect={selectIds} accounts={sortAccounts(pickableAccounts)} demo={false} onSaved={retryLoad} />
        <BulkCategoryPanel direction="income" rows={filtered} selected={selectedIds} onSelect={selectIds} demo={false} onSaved={retryLoad} />
      </div>}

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
                {formatCurrency(filteredTotal)}
              </span>
            </>
          }
        >
          <IncomeTable
            incomes={pagination.rows}
            selectedIds={selectedIds}
            onToggleSelection={mode === "real" ? toggleSelection : undefined}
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
                  <Button variant="outline" onClick={openAddForm}>เพิ่มรายรับ</Button>
                )
              }
            />
          </CardContent>
        </Card>
      )}

      {formOpen && <IncomeForm
        key={editing?.id ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        income={editing}
        onSubmit={handleSubmit}
      />}

      {detail && <TransactionDetailDialog
        row={detail}
        open={!formOpen && !analyzing && !deleting}
        onClose={() => setDetailId(null)}
        actions={{ onEdit: () => openEditForm(detail), onAnalyze: () => setAnalyzing(detail), onDelete: () => setDeleting(detail) }}
      />}

      {analyzing && <TransactionAnalysisDialog key={analyzing.id} row={analyzing} direction="income" demo={mode === "mock"} onClose={() => setAnalyzing(null)} onSaved={message => { setSavedId(analyzing.id); setSavedRevision(n => n + 1); notify.success(message); retryLoad(); }} />}

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="ลบรายรับ"
        description={
          deleting
            ? `ต้องการลบรายการ "${deleting.incomeType}" จำนวน ${formatCurrency(
                deleting.amount
              )} หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
