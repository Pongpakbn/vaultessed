"use client";

import { useMemo, useState } from "react";
import { Plus, TrendingUp } from "lucide-react";

import { EmptyState } from "@/components/dashboard/recent-expenses";
import { IncomeForm } from "@/components/incomes/income-form";
import { IncomeTable } from "@/components/incomes/income-table";
import { PageHeader } from "@/components/layout/page-header";
import { useFinance } from "@/components/providers/finance-provider";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { sortIncomesByDateDesc } from "@/lib/finance-calc";
import { formatCurrency } from "@/lib/format";
import type { Income, IncomeInput } from "@/types/finance";

export function IncomesContent() {
  const { incomes, addIncome, updateIncome, deleteIncome } = useFinance();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);
  const [deleting, setDeleting] = useState<Income | null>(null);

  const sorted = useMemo(
    () => sortIncomesByDateDesc(incomes),
    [incomes]
  );
  const total = incomes.reduce((sum, income) => sum + income.amount, 0);

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(income: Income) {
    setEditing(income);
    setFormOpen(true);
  }

  function handleSubmit(values: IncomeInput) {
    if (editing) {
      updateIncome(editing.id, values);
    } else {
      addIncome(values);
    }
  }

  function confirmDelete() {
    if (deleting) {
      deleteIncome(deleting.id);
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="รายรับ"
        description="ดู เพิ่ม และแก้ไขรายการรายรับทั้งหมด"
        action={
          <Button onClick={openAddForm}>
            <Plus className="size-4" />
            เพิ่มรายรับ
          </Button>
        }
      />

      {sorted.length > 0 ? (
        <>
          <p className="mb-2 text-sm text-muted-foreground">
            ทั้งหมด {sorted.length} รายการ · ยอดรวม{" "}
            <span className="font-bold text-success-strong">
              {formatCurrency(total)}
            </span>
          </p>
          <IncomeTable
            incomes={sorted}
            onEdit={openEditForm}
            onDelete={setDeleting}
          />
        </>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              icon={<TrendingUp className="size-8 text-muted-foreground/60" />}
              title="ยังไม่มีรายรับ"
              description="กดปุ่มเพิ่มรายรับเพื่อเริ่มบันทึก"
            />
          </CardContent>
        </Card>
      )}

      <IncomeForm
        key={editing?.id ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        income={editing}
        onSubmit={handleSubmit}
      />

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="ลบรายรับ"
        description={
          deleting
            ? `ต้องการลบรายการ "${deleting.incomeType}" จาก ${
                deleting.source
              } จำนวน ${formatCurrency(
                deleting.amount
              )} หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
