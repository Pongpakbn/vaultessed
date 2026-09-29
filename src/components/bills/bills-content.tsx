"use client";

// /bills page data + interactions.
//
// Data source comes from useBillsSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-bills-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation (including the active toggle). Failures keep
// the previous list and surface a readable Thai error; successes show
// a brief confirmation banner.

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Plus,
  TriangleAlert,
} from "lucide-react";

import { BillForm } from "@/components/bills/bill-form";
import { BillTable } from "@/components/bills/bill-table";
import { EmptyState } from "@/components/dashboard/recent-expenses";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  billsErrorMessage,
  CAN_FALLBACK_TO_BILL_MOCK,
  useBillsSource,
} from "@/hooks/use-bills-source";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createRecurringBill,
  deleteRecurringBill,
  toggleRecurringBill,
  updateRecurringBill,
} from "@/lib/data/recurring-bills";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { BillInput, RecurringBill } from "@/types/finance";

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function BillsContent() {
  const {
    mode,
    status,
    bills,
    setBills,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useBillsSource();
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringBill | null>(null);
  const [deleting, setDeleting] = useState<RecurringBill | null>(null);
  /** Bill whose active toggle is being written (row switch disabled). */
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Auto-hide the success feedback after a short moment.
  useEffect(() => {
    if (successMessage === null) return;
    const timer = setTimeout(() => setSuccessMessage(null), 2500);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const now = useMemo(() => new Date(), []);
  const activeBills = bills.filter((bill) => bill.isActive);
  const monthlyTotal = activeBills.reduce((sum, bill) => sum + bill.amount, 0);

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

  function openEditForm(bill: RecurringBill) {
    setEditing(bill);
    setFormOpen(true);
  }

  async function handleSubmit(values: BillInput) {
    setActionError(null);

    if (mode === "mock") {
      setBills((prev) =>
        editing
          ? prev.map((b) => (b.id === editing.id ? { ...b, ...values } : b))
          : [
              { ...values, id: newId("bill"), userId: MOCK_USER_ID },
              ...prev,
            ]
      );
      setSuccessMessage(
        editing ? "แก้ไขบิลแล้ว (โหมดตัวอย่าง)" : "เพิ่มบิลแล้ว (โหมดตัวอย่าง)"
      );
      return;
    }

    try {
      if (editing) {
        const updated = await updateRecurringBill(editing.id, values);
        if (updated) {
          setBills((prev) =>
            prev.map((b) => (b.id === updated.id ? updated : b))
          );
        }
        setSuccessMessage("บันทึกการแก้ไขเรียบร้อย");
      } else {
        const created = await createRecurringBill(values);
        setBills((prev) => [...prev, created]);
        setSuccessMessage("เพิ่มบิลประจำเรียบร้อย");
      }
    } catch (error) {
      setActionError(billsErrorMessage(error));
      throw error; // let the form keep its entered values
    }
  }

  async function handleToggleActive(bill: RecurringBill, isActive: boolean) {
    if (togglingId) return; // one toggle write at a time
    setActionError(null);

    if (mode === "mock") {
      setBills((prev) =>
        prev.map((b) => (b.id === bill.id ? { ...b, isActive } : b))
      );
      return;
    }

    setTogglingId(bill.id);
    try {
      const updated = await toggleRecurringBill(bill.id, isActive);
      setBills((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
      setSuccessMessage(
        isActive ? `เปิดใช้งาน "${updated.name}" แล้ว` : `ปิดใช้งาน "${updated.name}" แล้ว`
      );
    } catch (error) {
      setActionError(billsErrorMessage(error));
    } finally {
      setTogglingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setActionError(null);

    if (mode === "mock") {
      setBills((prev) => prev.filter((b) => b.id !== deleting.id));
      setDeleting(null);
      setSuccessMessage("ลบบิลแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      await deleteRecurringBill(deleting.id);
      setBills((prev) => prev.filter((b) => b.id !== deleting.id));
      setDeleting(null);
      setSuccessMessage("ลบบิลประจำเรียบร้อย");
    } catch (error) {
      setActionError(billsErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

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

      {successMessage ? (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm text-success-strong"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          <p className="flex-1">{successMessage}</p>
        </div>
      ) : null}

      {status === "loading" ? (
        <Card>
          <CardContent className="space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </CardContent>
        </Card>
      ) : status === "error" ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={<AlertTriangle className="size-8 text-destructive/70" />}
              title="โหลดบิลประจำไม่สำเร็จ"
              description={loadError ?? "กรุณาลองอีกครั้ง"}
            />
            <div className="flex flex-wrap justify-center gap-2 pb-2">
              <Button variant="outline" onClick={retryLoad}>
                ลองใหม่
              </Button>
              {CAN_FALLBACK_TO_BILL_MOCK ? (
                <Button variant="ghost" onClick={handleSwitchToMock}>
                  ใช้ข้อมูลตัวอย่าง (เฉพาะ Development)
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : bills.length > 0 ? (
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
