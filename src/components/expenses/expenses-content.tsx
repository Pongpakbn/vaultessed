"use client";

// /expenses page data + interactions.
//
// Data source comes from useExpensesSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-expenses-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation. Failures keep the previous list and surface a
// readable Thai error; successes show a brief confirmation toast.

import { SelectedAccountBar } from "@/components/wallet/selected-account-bar";
import { withDemoAccount } from "@/lib/demo-accounts";
import { useDemoMode } from "@/components/layout/demo-mode";
import { DownloadIcon, ListIcon, PlusIcon } from "@pongpakbn/icons";
import { EmptyBoxIllustration, NoResultsIllustration } from "@pongpakbn/illustrations";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryFilter } from "@/hooks/use-query-filter";
import { useAccountScope } from "@/hooks/use-account-scope";
import { BulkAccountPanel } from "@/components/shared/bulk-account-panel";
import { AccountFilter } from "@/components/shared/account-filter";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { ACCOUNT_FILTER_NONE, matchesAccountFilter, sortAccounts } from "@/lib/account-kinds";
import { BulkCategoryPanel, canBulkCategorize } from "@/components/shared/bulk-category-panel";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { TransactionDetailDialog } from "@/components/shared/transaction-detail-dialog";
import { TransactionAnalysisDialog } from "@/components/shared/transaction-analysis-dialog";
import { expenseCategory } from "@/lib/transaction-analysis";
import { isStatementRecord } from "@/lib/statement-record";

import type { ActiveFilterChip } from "@/components/shared/active-filter-chips";
import { ExpenseFilters } from "@/components/expenses/expense-filters";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { PageHeader } from "@/components/layout/page-header";
import { SectionNavigation } from "@/components/layout/section-navigation";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  ListErrorCard,
  ListLoadingCard,
  newId,
} from "@/components/shared/list-page";
import { DataTableCard } from "@/components/shared/data-table-card";
import { TablePagination } from "@/components/shared/table-pagination";
import {
  CAN_FALLBACK_TO_MOCK,
  expensesErrorMessage,
  useExpensesSource,
} from "@/hooks/use-expenses-source";
import { usePagination } from "@/hooks/use-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  createExpense,
  deleteExpense,
  updateExpense,
} from "@/lib/data/expenses";
import { downloadCsv, expensesCsv } from "@/lib/csv-export";
import { useAuth } from "@/components/providers/auth-provider";
import {
  expenseInScope,
  expenseListTotal,
  recentMonthOptions,
  sortExpensesByDateDesc,
  type ExpenseScope,
} from "@/lib/finance-calc";
import { formatCurrency, formatMonthLabel, getStatusLabel } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { notify } from "@/lib/notify";
import type { Expense, ExpenseInput, ExpenseStatus } from "@/types/finance";

export function ExpensesContent({
  initialAddOpen = false,
}: {
  /** Set by /expenses?add=1 (the mobile quick-add FAB). */
  initialAddOpen?: boolean;
}) {
  const router = useRouter();
  const months = useMemo(
    () => recentMonthOptions(new Date(), { back: 11, ahead: 0 }),
    []
  );
  // Same default as the dashboard and reports: this month. "ทุกเดือน" stays one pick away (?month=all).
  const currentMonth = months[0];
  const [month, setMonth] = useQueryFilter<string>("month", currentMonth);
  const [search, setSearch] = useQueryFilter<string>("q", "");
  const [category, setCategory] = useQueryFilter<string>("category", "all");
  const [statusFilter, setStatusFilter] = useQueryFilter<ExpenseStatus | "all">("status", "all");
  const { accounts: allAccounts } = useEntryAccounts(true);
  const [accountFilter, setAccountFilter] = useAccountScope(allAccounts);
  const pickableAccounts = allAccounts.filter(a => !a.archivedAt);
  const scope: ExpenseScope =
    statusFilter === "pending" ? "pending" : (month as ExpenseScope);

  const {
    mode,
    status,
    expenses,
    setExpenses,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useExpensesSource(scope);
  // sample data → the shell shows the demo banner (one place, every page)
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);

  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const [feedback, setFeedback] = useState("");
  const [savedId, setSavedId] = useState("");
  const [savedRevision, setSavedRevision] = useState(0);
  const [formOpen, setFormOpen] = useState(initialAddOpen);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [analyzing, setAnalyzing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = expenses.find(row => row.id === detailId);

  // A quick-add URL is an external navigation event, including repeated visits
  // to this same page. Consume it so closing/reloading does not reopen the form.
  useEffect(() => {
    if (!initialAddOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEditing(null);
    setFormOpen(true);
    const query = new URLSearchParams(window.location.search);
    query.delete("add");
    router.replace(`/expenses${query.size ? `?${query}` : ""}`, { scroll: false });
  }, [initialAddOpen, router]);

  const hasActiveFilters =
    search.trim() !== "" ||
    category !== "all" ||
    statusFilter !== "all" ||
    accountFilter !== "all" ||
    month !== currentMonth;

  // ---------- Filtering (view only — same rules as before) ----------

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortExpensesByDateDesc(
      expenses.filter(
        (expense) =>
          expenseInScope(expense, scope) &&
          (category === "all" || expenseCategory(expense) === category) &&
          (statusFilter === "all" || expense.status === statusFilter) &&
          matchesAccountFilter(expense, accountFilter) &&
          (!query ||
            `${expense.merchantName ?? ""} ${expense.statementOrigin?.description ?? ""}`.toLowerCase().includes(query))
      )
    );
  }, [expenses, scope, search, category, statusFilter, accountFilter]);

  const listTotal = expenseListTotal(filtered, statusFilter);

  const pagination = usePagination(
    filtered,
    [scope, search, category, statusFilter, accountFilter, savedId, savedRevision].join("|"),
    filtered.findIndex(row => row.id === savedId)
  );

  const selectionKey = [scope, search, category, statusFilter, accountFilter].join("|");
  const selectedIds = selection.key === selectionKey ? selection.ids.filter(id => filtered.some(row => row.id === id && canBulkCategorize(row))) : [];
  function selectIds(ids: string[]) { setSelection({ key: selectionKey, ids }); }
  function toggleSelection(id: string) { selectIds(selectedIds.includes(id) ? selectedIds.filter(value => value !== id) : [...selectedIds, id].slice(0, 500)); }

  const filterChips: ActiveFilterChip[] = [
    ...(month !== currentMonth ? [{ key: "month", label: `เดือน: ${month === "all" ? "ทุกเดือน" : formatMonthLabel(month.slice(0, 7))}`, onRemove: () => { setSelection({ key: "", ids: [] }); setMonth(currentMonth); } }] : []),
    ...(category !== "all" ? [{ key: "category", label: `หมวด: ${category}`, onRemove: () => { setSelection({ key: "", ids: [] }); setCategory("all"); } }] : []),
    ...(statusFilter !== "all" ? [{ key: "status", label: `สถานะ: ${getStatusLabel(statusFilter)}`, onRemove: () => { setSelection({ key: "", ids: [] }); setStatusFilter("all"); } }] : []),
    ...(accountFilter !== "all" ? [{ key: "account", label: `บัญชี: ${accountFilter === ACCOUNT_FILTER_NONE ? "ยังไม่ระบุบัญชี" : allAccounts.find(a => a.id === accountFilter)?.name ?? "บัญชีนี้"}`, onRemove: () => { setSelection({ key: "", ids: [] }); setAccountFilter("all"); } }] : []),
    ...(search.trim() !== "" ? [{ key: "search", label: `ค้นหา: ${search.trim()}`, onRemove: () => { setSelection({ key: "", ids: [] }); setSearch(""); } }] : []),
  ];

  function resetFilters() {
    setSelection({ key: "", ids: [] });
    setSearch("");
    setCategory("all");
    setStatusFilter("all");
    setAccountFilter("all");
    setMonth(currentMonth);
  }

  // ---------- CRUD (state changes only AFTER a successful request) ----------

  // Exports what the list shows: the selected month (or every pending
  // row) narrowed by any active search/category/status filter.
  function exportCsv() {
    downloadCsv(
      `expenses-${scope === "pending" || scope === "all" ? scope : scope.slice(0, 7)}.csv`,
      expensesCsv(filtered)
    );
  }

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(expense: Expense) {
    if (isStatementRecord(expense)) return;
    setEditing(expense);
    setFormOpen(true);
  }

  /** Clear the filters but land on the saved row's month, so the row is on screen even when it is not this month's. */
  function revealSaved(id: string, date: string) {
    resetFilters();
    const savedMonth = `${date.slice(0, 7)}-01`;
    if (savedMonth !== currentMonth) setMonth(months.includes(savedMonth) ? savedMonth : "all");
    setSavedId(id); setSavedRevision(n => n + 1); setFeedback("บันทึกรายจ่ายแล้ว · แสดงรายการที่บันทึกล่าสุดในตาราง");
  }

  async function handleSubmit(values: ExpenseInput) {
    if (mode === "mock") {
      const mockId = editing?.id ?? newId("exp");
      setExpenses((prev) =>
        editing
          ? prev.map((e) => (e.id === editing.id ? { ...e, ...values } : e))
          : [
              {
                ...withDemoAccount(values),
                id: mockId,
                userId: MOCK_USER_ID,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ]
      );
      revealSaved(mockId, values.expenseDate);
      notify.success(
        editing ? "แก้ไขรายการแล้ว (โหมดตัวอย่าง)" : "เพิ่มรายการแล้ว (โหมดตัวอย่าง)"
      );
      return;
    }

    try {
      if (editing) {
        const updated = await updateExpense(editing.id, values);
        if (updated) {
          setExpenses((prev) =>
            prev.map((e) => (e.id === updated.id ? { ...updated, analysis: e.analysis } : e))
          );
        }
        revealSaved(editing.id, values.expenseDate);
        notify.success("บันทึกการแก้ไขเรียบร้อย");
      } else {
        const created = await createExpense(values);
        setExpenses((prev) => [created, ...prev]);
        revealSaved(created.id, created.expenseDate);
        notify.success("เพิ่มรายจ่ายเรียบร้อย");
      }
    } catch (error) {
      throw new Error(expensesErrorMessage(error)); // form keeps values and shows inline error
    }
  }

  async function confirmDelete() {
    if (!deleting) return;

    if (mode === "mock") {
      setExpenses((prev) => prev.filter((e) => e.id !== deleting.id));
      setDeleting(null);
      setFeedback("ลบรายการแล้ว · รายการและยอดรวมอัปเดตแล้ว");
      notify.success("ลบรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      await deleteExpense(deleting.id);
      setExpenses((prev) => prev.filter((e) => e.id !== deleting.id));
      setDeleting(null);
      setFeedback("ลบรายการแล้ว · รายการและยอดรวมอัปเดตแล้ว");
      notify.success("ลบรายจ่ายเรียบร้อย");
    } catch (error) {
      notify.error(expensesErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

  return (
    <>
      <PageHeader
        title="รายการ"
        description="ดู เพิ่ม และแก้ไขรายการรายจ่ายทั้งหมด"
        tabs={<SectionNavigation />}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={status !== "ready" || filtered.length === 0}
            >
              <DownloadIcon className="size-4" />
              ส่งออก CSV
            </Button>
            <Button onClick={openAddForm}>
              <PlusIcon className="size-4" />
              เพิ่มรายจ่าย
            </Button>
          </div>
        }
      />
      <SelectedAccountBar note="รายการด้านล่างกรองตามบัตรนี้" />


      <ActionFeedback message={feedback} />
      {feedback.includes("เงินคืน") && <p className="mb-4 text-sm"><Link href="/incomes" className="text-text-link underline">ดูเงินคืนในหน้ารายรับ</Link></p>}

      <ExpenseFilters
        search={search}
        onSearchChange={value => { setSelection({ key: "", ids: [] }); setSearch(value); }}
        month={month}
        onMonthChange={value => { setSelection({ key: "", ids: [] }); setMonth(value); }}
        monthOptions={months}
        category={category}
        onCategoryChange={value => { setSelection({ key: "", ids: [] }); setCategory(value); }}
        status={statusFilter}
        onStatusChange={value => { setSelection({ key: "", ids: [] }); setStatusFilter(value); }}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
        chips={filterChips}
        accountFilter={<AccountFilter className="w-full sm:w-44" accounts={sortAccounts(allAccounts)} value={accountFilter} onChange={value => { setSelection({ key: "", ids: [] }); setAccountFilter(value); }} />}
      />

      {status === "ready" && <div className="mb-4 grid items-start gap-3 md:grid-cols-2">
        <BulkAccountPanel direction="expense" rows={filtered} selected={selectedIds} onSelect={selectIds} accounts={sortAccounts(pickableAccounts)} demo={mode === "mock"} onSaved={message => { setFeedback(message); retryLoad(); }} />
        <BulkCategoryPanel direction="expense" rows={filtered} selected={selectedIds} onSelect={selectIds} demo={mode === "mock"} onSaved={message => { setFeedback(message); retryLoad(); }} />
      </div>}

      {status === "loading" ? (
        <ListLoadingCard rows={6} />
      ) : status === "error" ? (
        <ListErrorCard
          title="โหลดรายจ่ายไม่สำเร็จ"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_MOCK ? switchToMock : undefined}
        />
      ) : filtered.length > 0 ? (
        <DataTableCard
          summary={
            <>
              พบ {filtered.length} รายการ · เงินออกรวมตามรายการ (
              {getStatusLabel(listTotal.status)}){" "}
              <span className="font-medium text-text-primary">
                {formatCurrency(listTotal.total)}
              </span>
            </>
          }
        >
          <ExpenseTable
            expenses={pagination.rows}
            selectedIds={selectedIds}
            onToggleSelection={mode === "real" ? toggleSelection : undefined}
            onView={row => setDetailId(row.id)}
          />
          <TablePagination pagination={pagination} />
        </DataTableCard>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              variant={hasActiveFilters ? "no-results" : "first-use"}
              illustration={hasActiveFilters ? <NoResultsIllustration /> : <EmptyBoxIllustration />}
              icon={hasActiveFilters ? undefined : <ListIcon className="size-6 text-text-secondary" aria-hidden="true" />}
              title={hasActiveFilters ? "ไม่พบรายการที่ตรงกับเงื่อนไข" : "ยังไม่มีรายจ่าย"}
              description={hasActiveFilters ? "ลองปรับคำค้นหาหรือตัวกรองใหม่" : "บันทึกรายการแรก หรือนำเข้าจาก Statement"}
              action={
                hasActiveFilters ? (
                  <Button variant="outline" onClick={resetFilters}>
                    ล้างตัวกรอง
                  </Button>
                ) : (
                  <Button onClick={openAddForm}>เพิ่มรายจ่าย</Button>
                )
              }
            />
          </CardContent>
        </Card>
      )}

      {formOpen && <ExpenseForm
        key={editing?.id ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        expense={editing}
        onSubmit={handleSubmit}
      />}

      {detail && <TransactionDetailDialog
        row={detail}
        open={!formOpen && !analyzing && !deleting}
        onClose={() => setDetailId(null)}
        onEdit={() => openEditForm(detail)}
        onAnalyze={() => setAnalyzing(detail)}
        onDelete={() => setDeleting(detail)}
      />}

      {analyzing && <TransactionAnalysisDialog key={analyzing.id} row={analyzing} direction="expense" demo={mode === "mock"} onClose={() => setAnalyzing(null)} onSaved={message => { resetFilters(); setSavedId(analyzing.id); setSavedRevision(n => n + 1); setFeedback(message); retryLoad(); }} />}

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="ลบรายจ่าย"
        description={
          deleting
            ? `ต้องการลบรายการ "${
                deleting.merchantName ?? "ไม่ระบุ"
              }" จำนวน ${formatCurrency(
                deleting.amount
              )} หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
