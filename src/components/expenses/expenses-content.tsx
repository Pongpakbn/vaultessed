"use client";

// /expenses page data + interactions.
//
// Data source comes from useExpensesSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-expenses-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation. Failures keep the previous list and surface a
// readable Thai error instead of being swallowed.

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Plus,
  Receipt,
  SearchX,
  TriangleAlert,
} from "lucide-react";

import { ExpenseFilters } from "@/components/expenses/expense-filters";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/dashboard/recent-expenses";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  CAN_FALLBACK_TO_MOCK,
  expensesErrorMessage,
  useExpensesSource,
} from "@/hooks/use-expenses-source";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createExpense,
  deleteExpense,
  updateExpense,
} from "@/lib/data/expenses";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { sortExpensesByDateDesc } from "@/lib/finance-calc";
import { formatCurrency } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Expense, ExpenseInput, ExpenseStatus } from "@/types/finance";

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function ExpensesContent() {
  const {
    mode,
    status,
    expenses,
    setExpenses,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useExpensesSource();
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [statusFilter, setStatusFilter] = useState<ExpenseStatus | "all">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);

  const hasActiveFilters =
    search.trim() !== "" || category !== "all" || statusFilter !== "all";

  // ---------- Filtering (view only — same rules as before) ----------

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortExpensesByDateDesc(
      expenses.filter(
        (expense) =>
          (category === "all" || expense.category === category) &&
          (statusFilter === "all" || expense.status === statusFilter) &&
          (!query ||
            (expense.merchantName ?? "").toLowerCase().includes(query))
      )
    );
  }, [expenses, search, category, statusFilter]);

  const filteredTotal = filtered.reduce((sum, e) => sum + e.amount, 0);

  function resetFilters() {
    setSearch("");
    setCategory("all");
    setStatusFilter("all");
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
      } else {
        const created = await createExpense(values);
        setExpenses((prev) => [created, ...prev]);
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
      return;
    }

    try {
      await deleteExpense(deleting.id);
      setExpenses((prev) => prev.filter((e) => e.id !== deleting.id));
      setDeleting(null);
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
          <Button onClick={openAddForm}>
            <Plus className="size-4" />
            เพิ่มรายจ่าย
          </Button>
        }
      />

      {mode === "mock" ? (
        <div className="mb-4 flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 sm:flex-row sm:items-center sm:justify-between dark:text-amber-300">
          <p>
            <span className="font-medium">ตัวอย่างข้อมูล (Demo)</span> —
            การเปลี่ยนแปลงจะไม่ถูกบันทึกลงฐานข้อมูลจริง
          </p>
          {isSupabaseConfigured ? (
            <Button variant="outline" size="sm" onClick={handleSwitchToReal}>
              เชื่อมต่อฐานข้อมูลจริง
            </Button>
          ) : null}
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <p className="flex-1">{actionError}</p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActionError(null)}
            aria-label="ปิดข้อความแจ้งเตือน"
          >
            ปิด
          </Button>
        </div>
      ) : null}

      <ExpenseFilters
        search={search}
        onSearchChange={setSearch}
        category={category}
        onCategoryChange={setCategory}
        status={statusFilter}
        onStatusChange={setStatusFilter}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      {status === "loading" ? (
        <Card>
          <CardContent className="space-y-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </CardContent>
        </Card>
      ) : status === "error" ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={<AlertTriangle className="size-8 text-destructive/70" />}
              title="โหลดรายจ่ายไม่สำเร็จ"
              description={loadError ?? "กรุณาลองอีกครั้ง"}
            />
            <div className="flex flex-wrap justify-center gap-2 pb-2">
              <Button variant="outline" onClick={retryLoad}>
                ลองใหม่
              </Button>
              {CAN_FALLBACK_TO_MOCK ? (
                <Button variant="ghost" onClick={handleSwitchToMock}>
                  ใช้ข้อมูลตัวอย่าง (เฉพาะ Development)
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : filtered.length > 0 ? (
        <>
          <p className="mb-2 text-sm text-muted-foreground">
            พบ {filtered.length} รายการ · ยอดรวม{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(filteredTotal)}
            </span>
          </p>
          <ExpenseTable
            expenses={filtered}
            onEdit={openEditForm}
            onDelete={setDeleting}
          />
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
