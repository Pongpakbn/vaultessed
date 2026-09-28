"use client";

import { useMemo, useState } from "react";
import { Plus, Receipt, SearchX } from "lucide-react";

import { ExpenseFilters } from "@/components/expenses/expense-filters";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { PageHeader } from "@/components/layout/page-header";
import { useFinance } from "@/components/providers/finance-provider";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { EmptyState } from "@/components/dashboard/recent-expenses";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { sortExpensesByDateDesc } from "@/lib/finance-calc";
import { formatCurrency } from "@/lib/format";
import type { Expense, ExpenseInput, ExpenseStatus } from "@/types/finance";

export function ExpensesContent() {
  const { expenses, addExpense, updateExpense, deleteExpense } = useFinance();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState<ExpenseStatus | "all">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);

  const hasActiveFilters =
    search.trim() !== "" || category !== "all" || status !== "all";

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortExpensesByDateDesc(
      expenses.filter(
        (expense) =>
          (category === "all" || expense.category === category) &&
          (status === "all" || expense.status === status) &&
          (!query ||
            (expense.merchantName ?? "").toLowerCase().includes(query))
      )
    );
  }, [expenses, search, category, status]);

  const filteredTotal = filtered.reduce((sum, e) => sum + e.amount, 0);

  function resetFilters() {
    setSearch("");
    setCategory("all");
    setStatus("all");
  }

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(expense: Expense) {
    setEditing(expense);
    setFormOpen(true);
  }

  function handleSubmit(values: ExpenseInput) {
    if (editing) {
      updateExpense(editing.id, values);
    } else {
      addExpense(values);
    }
  }

  function confirmDelete() {
    if (deleting) {
      deleteExpense(deleting.id);
      setDeleting(null);
    }
  }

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

      <ExpenseFilters
        search={search}
        onSearchChange={setSearch}
        category={category}
        onCategoryChange={setCategory}
        status={status}
        onStatusChange={setStatus}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      {filtered.length > 0 ? (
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
