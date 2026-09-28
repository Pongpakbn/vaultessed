"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Plus } from "lucide-react";

import { BillForm } from "@/components/bills/bill-form";
import { BillTable } from "@/components/bills/bill-table";
import { EmptyState } from "@/components/dashboard/recent-expenses";
import { PageHeader } from "@/components/layout/page-header";
import { useFinance } from "@/components/providers/finance-provider";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import type { BillInput, RecurringBill } from "@/types/finance";

export function BillsContent() {
  const { bills, addBill, updateBill, deleteBill } = useFinance();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringBill | null>(null);
  const [deleting, setDeleting] = useState<RecurringBill | null>(null);

  const now = useMemo(() => new Date(), []);
  const activeBills = bills.filter((bill) => bill.isActive);
  const monthlyTotal = activeBills.reduce((sum, bill) => sum + bill.amount, 0);

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(bill: RecurringBill) {
    setEditing(bill);
    setFormOpen(true);
  }

  function handleSubmit(values: BillInput) {
    if (editing) {
      updateBill(editing.id, values);
    } else {
      addBill(values);
    }
  }

  function handleToggleActive(bill: RecurringBill, isActive: boolean) {
    updateBill(bill.id, { isActive });
  }

  function confirmDelete() {
    if (deleting) {
      deleteBill(deleting.id);
      setDeleting(null);
    }
  }

  return (
    <>
      <PageHeader
        title="บิลประจำ"
        description="บิลที่เกิดขึ้นซ้ำทุกเดือน เช่น ค่าเช่า ค่าไฟ ค่าอินเทอร์เน็ต"
        action={
          <Button onClick={openAddForm}>
            <Plus className="size-4" />
            เพิ่มบิลประจำ
          </Button>
        }
      />

      {bills.length > 0 ? (
        <>
          <p className="mb-2 text-sm text-muted-foreground">
            เปิดใช้งาน {activeBills.length} จาก {bills.length} บิล · รวมต่อเดือน{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(monthlyTotal)}
            </span>
          </p>
          <BillTable
            bills={bills}
            now={now}
            onEdit={openEditForm}
            onDelete={setDeleting}
            onToggleActive={handleToggleActive}
          />
        </>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              icon={<CalendarClock className="size-8 text-muted-foreground/60" />}
              title="ยังไม่มีบิลประจำ"
              description="กดปุ่มเพิ่มบิลประจำเพื่อเริ่มบันทึก"
            />
          </CardContent>
        </Card>
      )}

      <BillForm
        key={editing?.id ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        bill={editing}
        onSubmit={handleSubmit}
      />

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="ลบบิลประจำ"
        description={
          deleting
            ? `ต้องการลบบิล "${deleting.name}" จำนวน ${formatCurrency(
                deleting.amount
              )} ต่อเดือน หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
