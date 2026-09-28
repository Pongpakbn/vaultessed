"use client";

import { useMemo, useState } from "react";
import { PiggyBank, Plus } from "lucide-react";

import { EmptyState } from "@/components/dashboard/recent-expenses";
import { BudgetCard } from "@/components/budgets/budget-card";
import { BudgetForm } from "@/components/budgets/budget-form";
import { PageHeader } from "@/components/layout/page-header";
import { useFinance } from "@/components/providers/finance-provider";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  categoryTotals,
  countableExpensesInMonth,
} from "@/lib/finance-calc";
import { CATEGORIES } from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import type { Budget, BudgetInput } from "@/types/finance";

export function BudgetsContent() {
  const { expenses, budgets, addBudget, updateBudget, deleteBudget } =
    useFinance();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [deleting, setDeleting] = useState<Budget | null>(null);

  const now = useMemo(() => new Date(), []);

  /** Used amount per category, from this month's confirmed expenses. */
  const usedByCategory = useMemo(() => {
    const totals = categoryTotals(countableExpensesInMonth(expenses, now));
    return new Map(totals.map(({ category, total }) => [category, total]));
  }, [expenses, now]);

  const sortedBudgets = useMemo(
    () => [...budgets].sort((a, b) => a.category.localeCompare(b.category, "th")),
    [budgets]
  );

  const totalLimit = budgets.reduce((sum, b) => sum + b.amount, 0);
  const totalUsed = budgets.reduce(
    (sum, b) => sum + (usedByCategory.get(b.category) ?? 0),
    0
  );

  const takenCategories = budgets.map((b) => b.category);
  const allCategoriesTaken = takenCategories.length >= CATEGORIES.length;

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(budget: Budget) {
    setEditing(budget);
    setFormOpen(true);
  }

  function handleSubmit(values: BudgetInput) {
    if (editing) {
      updateBudget(editing.id, values);
    } else {
      addBudget(values);
    }
  }

  function confirmDelete() {
    if (deleting) {
      deleteBudget(deleting.id);
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="งบประมาณ"
        description="วงเงินต่อเดือนแยกตามหมวดหมู่ — ยอดใช้ไปคำนวณจากรายจ่ายที่ยืนยันแล้วในเดือนนี้"
        action={
          <Button onClick={openAddForm} disabled={allCategoriesTaken}>
            <Plus className="size-4" />
            เพิ่มงบประมาณ
          </Button>
        }
      />

      {sortedBudgets.length > 0 ? (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            งบรวม <span className="font-medium text-foreground">{formatCurrency(totalLimit)}</span>{" "}
            · ใช้ไป{" "}
            <span className="font-medium text-foreground">{formatCurrency(totalUsed)}</span>{" "}
            · คงเหลือ{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(totalLimit - totalUsed)}
            </span>
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {sortedBudgets.map((budget) => (
              <BudgetCard
                key={budget.id}
                category={budget.category}
                limit={budget.amount}
                used={usedByCategory.get(budget.category) ?? 0}
                onEdit={() => openEditForm(budget)}
                onDelete={() => setDeleting(budget)}
              />
            ))}
          </div>
        </>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              icon={<PiggyBank className="size-8 text-muted-foreground/60" />}
              title="ยังไม่มีงบประมาณ"
              description="กำหนดงบรายเดือนเพื่อคุมค่าใช้จ่ายแยกตามหมวดหมู่"
            />
          </CardContent>
        </Card>
      )}

      <BudgetForm
        key={editing?.id ?? "new"}
        open={formOpen && !allCategoriesTaken}
        onOpenChange={setFormOpen}
        budget={editing}
        takenCategories={takenCategories}
        onSubmit={handleSubmit}
      />

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="ลบงบประมาณ"
        description={
          deleting
            ? `ต้องการลบงบหมวด "${deleting.category}" วงเงิน ${formatCurrency(
                deleting.amount
              )} ต่อเดือน หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
