"use client";

// /pending: the review queue for expenses that arrived unconfirmed
// (LINE slips and messages). Each item is confirmed, edited, or
// cancelled here; a confirmed item starts counting toward totals.
// Like /expenses, the list changes only after the database confirms.

import { useMemo, useState } from "react";
import { CheckCircle2, Pencil } from "lucide-react";

import { ExpenseForm } from "@/components/expenses/expense-form";
import { PageHeader } from "@/components/layout/page-header";
import { usePendingCount } from "@/components/providers/pending-count-provider";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import {
  ActionErrorAlert,
  DemoBanner,
  ListErrorCard,
  ListLoadingCard,
  SuccessBanner,
  useAutoHideMessage,
} from "@/components/shared/list-page";
import { SignedAmount } from "@/components/shared/signed-amount";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  CAN_FALLBACK_TO_MOCK,
  expensesErrorMessage,
  useExpensesSource,
} from "@/hooks/use-expenses-source";
import { updateExpense } from "@/lib/data/expenses";
import { expenseListTotal, sortExpensesByDateDesc } from "@/lib/finance-calc";
import {
  formatCategory,
  formatCurrency,
  formatDate,
  formatSource,
} from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { Expense, ExpenseInput } from "@/types/finance";

const merchantOf = (expense: Expense) => expense.merchantName ?? "ไม่ระบุร้าน";

export function PendingReviewContent() {
  const {
    mode,
    status,
    expenses,
    setExpenses,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useExpensesSource("pending");
  const { refresh: refreshPendingCount } = usePendingCount();
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useAutoHideMessage();
  /** Item whose confirm or cancel is in flight; its buttons wait. */
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [cancelling, setCancelling] = useState<Expense | null>(null);

  const pending = useMemo(
    () => sortExpensesByDateDesc(expenses.filter((e) => e.status === "pending")),
    [expenses]
  );
  const pendingTotal = expenseListTotal(pending, "pending").total;

  /** Writes `changes`, then swaps the stored row into the list (an
   *  item that is no longer pending drops out of the view). */
  async function save(expense: Expense, changes: Partial<ExpenseInput>) {
    if (mode === "mock") {
      setExpenses((prev) =>
        prev.map((e) => (e.id === expense.id ? { ...e, ...changes } : e))
      );
      return;
    }
    const updated = await updateExpense(expense.id, changes);
    if (updated) {
      setExpenses((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
    }
    refreshPendingCount();
  }

  async function review(expense: Expense, next: "confirmed" | "cancelled") {
    if (busyId) return;
    setActionError(null);
    setBusyId(expense.id);
    try {
      await save(expense, { status: next });
      setSuccessMessage(
        next === "confirmed"
          ? `ยืนยัน "${merchantOf(expense)}" แล้ว · นับในยอดรายจ่ายแล้ว`
          : `ยกเลิก "${merchantOf(expense)}" แล้ว`
      );
    } catch (error) {
      setActionError(expensesErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  async function handleEditSubmit(values: ExpenseInput) {
    if (!editing) return;
    setActionError(null);
    try {
      await save(editing, values);
      setSuccessMessage("บันทึกการแก้ไขเรียบร้อย");
    } catch (error) {
      setActionError(expensesErrorMessage(error));
      throw error; // the form keeps the entered values
    }
  }

  return (
    <>
      <PageHeader
        title="รอตรวจสอบ"
        description="รายการจาก LINE และสลิปที่ยังไม่ได้ยืนยัน · ยืนยันแล้วจึงนับในยอดรายจ่าย"
      />

      {mode === "mock" ? (
        <DemoBanner
          message="การเปลี่ยนแปลงจะไม่ถูกบันทึกลงฐานข้อมูลจริง"
          onSwitchToReal={isSupabaseConfigured ? switchToReal : undefined}
        />
      ) : null}

      {actionError ? (
        <ActionErrorAlert message={actionError} onDismiss={() => setActionError(null)} />
      ) : null}

      {successMessage ? <SuccessBanner message={successMessage} /> : null}

      {status === "loading" ? (
        <ListLoadingCard rows={4} />
      ) : status === "error" ? (
        <ListErrorCard
          title="โหลดรายการรอตรวจสอบไม่สำเร็จ"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_MOCK ? switchToMock : undefined}
        />
      ) : pending.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={<CheckCircle2 className="size-8 text-success" />}
              title="ไม่มีรายการรอตรวจสอบ"
              description="รายการจาก LINE ที่ต้องยืนยันจะขึ้นที่นี่"
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            {pending.length} รายการ · รวม{" "}
            <span className="font-medium text-foreground tabular-nums">
              {formatCurrency(pendingTotal)}
            </span>{" "}
            ที่ยังไม่นับในยอดรายจ่าย
          </p>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pending.map((expense) => (
              <li key={expense.id}>
                <PendingItem
                  expense={expense}
                  busy={busyId === expense.id}
                  onConfirm={() => void review(expense, "confirmed")}
                  onEdit={() => setEditing(expense)}
                  onCancel={() => setCancelling(expense)}
                />
              </li>
            ))}
          </ul>
        </>
      )}

      <ExpenseForm
        key={editing?.id ?? "none"}
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        expense={editing}
        onSubmit={handleEditSubmit}
      />

      {/* A cancelled item is recoverable only by editing it back on
          /expenses, so cancelling asks first. */}
      <ConfirmDeleteDialog
        open={cancelling !== null}
        onOpenChange={(open) => {
          if (!open) setCancelling(null);
        }}
        title="ยกเลิกรายการนี้"
        description={
          cancelling
            ? `ยกเลิก "${merchantOf(cancelling)}" จำนวน ${formatCurrency(cancelling.amount)} หรือไม่? รายการที่ยกเลิกแล้วจะไม่ถูกนับในยอดรวม และแก้กลับได้ที่หน้ารายจ่าย`
            : ""
        }
        confirmLabel="ยกเลิกรายการ"
        busyLabel="กำลังยกเลิก…"
        onConfirm={async () => {
          if (!cancelling) return;
          const expense = cancelling;
          setCancelling(null);
          await review(expense, "cancelled");
        }}
      />
    </>
  );
}

function PendingItem({
  expense,
  busy,
  onConfirm,
  onEdit,
  onCancel,
}: {
  expense: Expense;
  busy: boolean;
  onConfirm: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const merchant = merchantOf(expense);
  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-medium">{merchant}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatDate(expense.expenseDate)} · {formatCategory(expense.category)}
            </p>
          </div>
          <span className="shrink-0 text-h6 tabular-nums text-danger-strong">
            <SignedAmount sign="−" amount={expense.amount} />
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">{formatSource(expense.source)}</Badge>
          {expense.aiConfidence != null ? (
            <span>อ่านจากสลิป มั่นใจ {Math.round(expense.aiConfidence * 100)}%</span>
          ) : null}
        </div>

        {expense.note ? (
          <p className="line-clamp-2 text-xs text-muted-foreground">{expense.note}</p>
        ) : null}

        <div className="mt-auto flex gap-2 pt-1">
          <Button
            className="flex-1"
            disabled={busy}
            onClick={onConfirm}
            aria-label={`ยืนยันรายการ ${merchant}`}
          >
            {busy ? "กำลังบันทึก…" : "ยืนยัน"}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={onEdit}
            aria-label={`แก้ไขรายการ ${merchant}`}
          >
            <Pencil className="size-4" />
            แก้ไข
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={onCancel}
            aria-label={`ยกเลิกรายการ ${merchant}`}
          >
            ยกเลิก
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
