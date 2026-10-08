"use client";

// /expenses page data + interactions.
//
// Data source comes from useExpensesSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-expenses-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation. Failures keep the previous list and surface a
// readable Thai error; successes show a brief confirmation banner.

import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Plus, Receipt, SearchX, Upload } from "lucide-react";

import { ExpenseFilters } from "@/components/expenses/expense-filters";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  ActionErrorAlert,
  DemoBanner,
  ListErrorCard,
  ListLoadingCard,
  newId,
  SuccessBanner,
  useAutoHideMessage,
} from "@/components/shared/list-page";
import {
  CAN_FALLBACK_TO_MOCK,
  expensesErrorMessage,
  useExpensesSource,
} from "@/hooks/use-expenses-source";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  createExpense,
  deleteExpense,
  updateExpense,
} from "@/lib/data/expenses";
import { downloadCsv, expensesCsv } from "@/lib/csv-export";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  expenseInScope,
  expenseListTotal,
  recentMonthOptions,
  sortExpensesByDateDesc,
  type ExpenseScope,
} from "@/lib/finance-calc";
import { formatCurrency, getStatusLabel } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Expense, ExpenseInput, ExpenseStatus } from "@/types/finance";

/** Rows rendered per "show more" step; totals still use the whole month. */
const PAGE_SIZE = 50;

export function ExpensesContent({
  initialAddOpen = false,
}: {
  /** Set by /expenses?add=1 (the mobile quick-add FAB). */
  initialAddOpen?: boolean;
}) {
  const months = useMemo(
    () => recentMonthOptions(new Date(), { back: 11, ahead: 0 }),
    []
  );
  const [month, setMonth] = useState(months[0]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [statusFilter, setStatusFilter] = useState<ExpenseStatus | "all">("all");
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
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useAutoHideMessage();

  const [formOpen, setFormOpen] = useState(initialAddOpen);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);

  const hasActiveFilters =
    search.trim() !== "" ||
    category !== "all" ||
    statusFilter !== "all" ||
    month !== months[0];

  // ---------- Filtering (view only — same rules as before) ----------

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortExpensesByDateDesc(
      expenses.filter(
        (expense) =>
          expenseInScope(expense, scope) &&
          (category === "all" || expense.category === category) &&
          (statusFilter === "all" || expense.status === statusFilter) &&
          (!query ||
            (expense.merchantName ?? "").toLowerCase().includes(query))
      )
    );
  }, [expenses, scope, search, category, statusFilter]);

  const listTotal = expenseListTotal(filtered, statusFilter);

  // Any filter change starts the list from the top again.
  const filterKey = [scope, search, category, statusFilter].join("|");
  const [page, setPage] = useState({ key: filterKey, count: PAGE_SIZE });
  const visibleCount = page.key === filterKey ? page.count : PAGE_SIZE;

  function resetFilters() {
    setSearch("");
    setCategory("all");
    setStatusFilter("all");
    setMonth(months[0]);
  }

  // ---------- CRUD (state changes only AFTER a successful request) ----------

  function handleSwitchToMock() {
    setActionError(null);
    switchToMock();
  }

  function handleSwitchToReal() {
    setActionError(null);
    switchToReal();
  }

  // Exports what the list shows: the selected month (or every pending
  // row) narrowed by any active search/category/status filter.
  function exportCsv() {
    downloadCsv(
      `expenses-${scope === "pending" ? "pending" : scope.slice(0, 7)}.csv`,
      expensesCsv(filtered)
    );
  }

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(expense: Expense) {
    setEditing(expense);
    setFormOpen(true);
  }

  async function handleSubmit(values: ExpenseInput) {
    setActionError(null);

    if (mode === "mock") {
      setExpenses((prev) =>
        editing
          ? prev.map((e) => (e.id === editing.id ? { ...e, ...values } : e))
          : [
              {
                ...values,
                id: newId("exp"),
                userId: MOCK_USER_ID,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ]
      );
      setSuccessMessage(
        editing ? "แก้ไขรายการแล้ว (โหมดตัวอย่าง)" : "เพิ่มรายการแล้ว (โหมดตัวอย่าง)"
      );
      return;
    }

    try {
      if (editing) {
        const updated = await updateExpense(editing.id, values);
        if (updated) {
          setExpenses((prev) =>
            prev.map((e) => (e.id === updated.id ? updated : e))
          );
        }
        setSuccessMessage("บันทึกการแก้ไขเรียบร้อย");
      } else {
        const created = await createExpense(values);
        setExpenses((prev) => [created, ...prev]);
        setSuccessMessage("เพิ่มรายจ่ายเรียบร้อย");
      }
    } catch (error) {
      setActionError(expensesErrorMessage(error));
      throw error; // let the form keep its entered values
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setActionError(null);

    if (mode === "mock") {
      setExpenses((prev) => prev.filter((e) => e.id !== deleting.id));
      setDeleting(null);
      setSuccessMessage("ลบรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      await deleteExpense(deleting.id);
      setExpenses((prev) => prev.filter((e) => e.id !== deleting.id));
      setDeleting(null);
      setSuccessMessage("ลบรายจ่ายเรียบร้อย");
    } catch (error) {
      setActionError(expensesErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

  return (
    <>
      <PageHeader
        title="รายจ่าย"
        description="ดู เพิ่ม และแก้ไขรายการรายจ่ายทั้งหมด"
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={status !== "ready" || filtered.length === 0}
            >
              <Download className="size-4" />
              ส่งออก CSV
            </Button>
            <Link
              href="/expenses/import"
              className={buttonVariants({ variant: "outline" })}
            >
              <Upload className="size-4" />
              นำเข้า CSV
            </Link>
            <Button onClick={openAddForm}>
              <Plus className="size-4" />
              เพิ่มรายจ่าย
            </Button>
          </div>
        }
      />

      {mode === "mock" ? (
        <DemoBanner
          message="การเปลี่ยนแปลงจะไม่ถูกบันทึกลงฐานข้อมูลจริง"
          onSwitchToReal={isSupabaseConfigured ? handleSwitchToReal : undefined}
        />
      ) : null}

      {actionError ? (
        <ActionErrorAlert
          message={actionError}
          onDismiss={() => setActionError(null)}
        />
      ) : null}

      {successMessage ? <SuccessBanner message={successMessage} /> : null}

      <ExpenseFilters
        search={search}
        onSearchChange={setSearch}
        month={month}
        onMonthChange={setMonth}
        monthOptions={months}
        category={category}
        onCategoryChange={setCategory}
        status={statusFilter}
        onStatusChange={setStatusFilter}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      {status === "loading" ? (
        <ListLoadingCard rows={6} />
      ) : status === "error" ? (
        <ListErrorCard
          title="โหลดรายจ่ายไม่สำเร็จ"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_MOCK ? handleSwitchToMock : undefined}
        />
      ) : filtered.length > 0 ? (
        <>
          <p className="mb-2 text-sm text-muted-foreground">
            พบ {filtered.length} รายการ · ยอดรวม (
            {getStatusLabel(listTotal.status)}){" "}
            <span className="font-medium text-foreground">
              {formatCurrency(listTotal.total)}
            </span>
          </p>
          <ExpenseTable
            expenses={filtered.slice(0, visibleCount)}
            onEdit={openEditForm}
            onDelete={setDeleting}
          />
          {filtered.length > visibleCount ? (
            <div className="mt-3 flex justify-center">
              <Button
                variant="outline"
                onClick={() =>
                  setPage({ key: filterKey, count: visibleCount + PAGE_SIZE })
                }
              >
                แสดงเพิ่ม ({filtered.length - visibleCount} รายการ)
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              icon={
                hasActiveFilters ? (
                  <SearchX className="size-8 text-muted-foreground/60" />
                ) : (
                  <Receipt className="size-8 text-muted-foreground/60" />
                )
              }
              title={
                hasActiveFilters
                  ? "ไม่พบรายการที่ตรงกับเงื่อนไข"
                  : "ยังไม่มีรายจ่าย"
              }
              description={
                hasActiveFilters
                  ? "ลองปรับคำค้นหาหรือตัวกรองใหม่"
                  : "กดปุ่มเพิ่มรายจ่ายเพื่อเริ่มบันทึก"
              }
            />
            {hasActiveFilters ? (
              <div className="flex justify-center pb-2">
                <Button variant="outline" onClick={resetFilters}>
                  ล้างตัวกรอง
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      <ExpenseForm
        key={editing?.id ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        expense={editing}
        onSubmit={handleSubmit}
      />

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="ลบรายจ่าย"
        description={
          deleting
            ? `ต้องการลบรายการ "${
                deleting.merchantName ?? "ไม่ระบุร้าน"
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
