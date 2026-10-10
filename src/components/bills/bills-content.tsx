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

import { useMemo, useState } from "react";
import { CalendarClock, Plus } from "lucide-react";

import { BillForm } from "@/components/bills/bill-form";
import { BillHistoryDialog } from "@/components/bills/bill-history-dialog";
import { BillTable } from "@/components/bills/bill-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/layout/page-header";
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
import { DataTableCard } from "@/components/shared/data-table-card";
import { TablePagination } from "@/components/shared/table-pagination";
import {
  billsErrorMessage,
  CAN_FALLBACK_TO_BILL_MOCK,
  useBillsSource,
} from "@/hooks/use-bills-source";
import { usePagination } from "@/hooks/use-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  createRecurringBill,
  deleteRecurringBill,
  isRecurringBillsError,
  payRecurringBill,
  toggleRecurringBill,
  updateRecurringBill,
} from "@/lib/data/recurring-bills";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { billMonthlyEquivalent } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { BillInput, RecurringBill } from "@/types/finance";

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
  const [successMessage, setSuccessMessage] = useAutoHideMessage();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringBill | null>(null);
  const [deleting, setDeleting] = useState<RecurringBill | null>(null);
  /** Bill whose active toggle is being written (row switch disabled). */
  const [togglingId, setTogglingId] = useState<string | null>(null);
  /** Bill occurrence awaiting the "paid" confirmation dialog. */
  const [paying, setPaying] = useState<{ bill: RecurringBill; dueDate: string } | null>(null);
  const [historyFor, setHistoryFor] = useState<RecurringBill | null>(null);

  const now = useMemo(() => new Date(), []);
  const activeBills = bills.filter((bill) => bill.isActive);
  const pagination = usePagination(bills, "");
  const monthlyTotal = activeBills.reduce(
    (sum, bill) => sum + billMonthlyEquivalent(bill),
    0
  );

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
        description="บิลที่เกิดขึ้นซ้ำ รายเดือน รายสัปดาห์ หรือรายปี เช่น ค่าเช่า ค่าไฟ ค่าประกัน"
        action={
          <Button onClick={openAddForm}>
            <Plus className="size-4" />
            เพิ่มบิลประจำ
          </Button>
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

      {status === "loading" ? (
        <ListLoadingCard rows={5} />
      ) : status === "error" ? (
        <ListErrorCard
          title="โหลดบิลประจำไม่สำเร็จ"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_BILL_MOCK ? handleSwitchToMock : undefined}
        />
      ) : bills.length > 0 ? (
        <DataTableCard
          summary={
            <>
              เปิดใช้งาน {activeBills.length} จาก {bills.length} บิล · รวมต่อเดือน{" "}
              <span className="font-medium text-foreground">
                {formatCurrency(monthlyTotal)}
              </span>
            </>
          }
        >
          <BillTable
            bills={pagination.rows}
            now={now}
            togglingId={togglingId}
            onEdit={openEditForm}
            onDelete={setDeleting}
            onToggleActive={handleToggleActive}
            onPay={(bill, dueDate) => setPaying({ bill, dueDate })}
            onHistory={setHistoryFor}
          />
          <TablePagination pagination={pagination} />
        </DataTableCard>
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

      <ConfirmDeleteDialog
        open={paying !== null}
        onOpenChange={(next) => {
          if (!next) setPaying(null);
        }}
        title="บันทึกว่าจ่ายบิลแล้ว"
        description={
          paying
            ? `บันทึกการจ่าย "${paying.bill.name}" งวดวันที่ ${formatDate(
                paying.dueDate
              )} จำนวน ${formatCurrency(paying.bill.amount)} เป็นรายจ่ายของวันนี้`
            : ""
        }
        confirmLabel="บันทึกว่าจ่ายแล้ว"
        busyLabel="กำลังบันทึก…"
        onConfirm={async () => {
          if (!paying) return;
          const { bill, dueDate } = paying;
          setActionError(null);
          if (mode === "real") {
            try {
              await payRecurringBill(bill.id, dueDate);
            } catch (error) {
              setActionError(
                isRecurringBillsError(error) ? error.message : billsErrorMessage(error)
              );
              throw error; // keep the dialog open
            }
          }
          setBills((prev) =>
            prev.map((b) => (b.id === bill.id ? { ...b, lastPaidDueDate: dueDate } : b))
          );
          setSuccessMessage(
            mode === "real"
              ? `บันทึกจ่าย "${bill.name}" แล้ว`
              : `บันทึกจ่าย "${bill.name}" แล้ว (โหมดตัวอย่าง)`
          );
        }}
      />

      {historyFor ? (
        <BillHistoryDialog
          key={historyFor.id}
          bill={historyFor}
          demo={mode === "mock"}
          onOpenChange={(next) => {
            if (!next) setHistoryFor(null);
          }}
        />
      ) : null}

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
