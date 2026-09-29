"use client";

// /budgets page data + interactions.
//
// Data source comes from useBudgetsSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-budgets-source. A month selector picks
// which month's budgets (and their usage summaries) are shown.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation. Duplicate categories in one month are blocked
// both in the UI and by the DB's UNIQUE constraint (error 23505).

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  PiggyBank,
  Plus,
  TriangleAlert,
} from "lucide-react";

import { EmptyState } from "@/components/dashboard/recent-expenses";
import { BudgetCard } from "@/components/budgets/budget-card";
import { BudgetForm } from "@/components/budgets/budget-form";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  budgetsErrorMessage,
  CAN_FALLBACK_TO_BUDGET_MOCK,
  mockBudgetSummaries,
  useBudgetsSource,
} from "@/hooks/use-budgets-source";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createBudget,
  deleteBudget,
  updateBudget,
} from "@/lib/data/budgets";
import { CATEGORIES } from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { formatCurrency, formatMonthLabel } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Budget, BudgetInput } from "@/types/finance";

/** Month picker window: 5 back, current, 1 ahead. */
function monthOptions(): string[] {
  const now = new Date();
  const options: string[] = [];
  for (let offset = -5; offset <= 1; offset++) {
    const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    options.push(`${monthKey}-01`);
  }
  return options.reverse(); // newest first
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function BudgetsContent() {
  const {
    mode,
    status,
    monthStart,
    switchMonth,
    budgets,
    setBudgets,
    summaries,
    setSummaries,
    loadError,
    reload,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useBudgetsSource();
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [deleting, setDeleting] = useState<Budget | null>(null);

  // Auto-hide the success feedback after a short moment.
  useEffect(() => {
    if (successMessage === null) return;
    const timer = setTimeout(() => setSuccessMessage(null), 2500);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const months = useMemo(() => monthOptions(), []);
  const monthLabel = formatMonthLabel(monthStart.slice(0, 7));

  // Summaries carry the same totals — use them for the header line so
  // the numbers always match the cards.
  const totalLimit = summaries.reduce((sum, s) => sum + s.budgetAmount, 0);
  const totalUsed = summaries.reduce((sum, s) => sum + s.spentAmount, 0);

  const takenCategories = budgets.map((b) => b.category);
  const allCategoriesTaken = takenCategories.length >= CATEGORIES.length;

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

  function openEditForm(budget: Budget) {
    setEditing(budget);
    setFormOpen(true);
  }

  async function handleSubmit(values: BudgetInput) {
    setActionError(null);

    if (mode === "mock") {
      const next = editing
        ? budgets.map((b) =>
            b.id === editing.id ? { ...b, ...values } : b
          )
        : [
            { ...values, id: newId("budget"), userId: MOCK_USER_ID },
            ...budgets,
          ];
      setBudgets(next);
      setSummaries(mockBudgetSummaries(monthStart, next));
      setSuccessMessage(
        editing ? "แก้ไขงบแล้ว (โหมดตัวอย่าง)" : "เพิ่มงบแล้ว (โหมดตัวอย่าง)"
      );
      return;
    }

    try {
      if (editing) {
        await updateBudget(editing.id, values);
        setSuccessMessage("บันทึกการแก้ไขเรียบร้อย");
      } else {
        // Extra client-side guard (the DB UNIQUE is the real wall).
        if (budgets.some((b) => b.category === values.category)) {
          setActionError("หมวดหมู่นี้ตั้งงบไว้แล้วในเดือนนี้");
          throw new Error("duplicate");
        }
        await createBudget(values);
        setSuccessMessage("เพิ่มงบประมาณเรียบร้อย");
      }
      reload(); // refetch after the database confirmed
    } catch (error) {
      setActionError((error as Error).message.startsWith("duplicate")
        ? "หมวดหมู่นี้ตั้งงบไว้แล้วในเดือนนี้"
        : budgetsErrorMessage(error));
      throw error;
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setActionError(null);

    if (mode === "mock") {
      const next = budgets.filter((b) => b.id !== deleting.id);
      setBudgets(next);
      setSummaries(mockBudgetSummaries(monthStart, next));
      setDeleting(null);
      setSuccessMessage("ลบงบแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      await deleteBudget(deleting.id);
      setDeleting(null);
      setSuccessMessage("ลบงบประมาณเรียบร้อย");
      reload();
    } catch (error) {
      setActionError(budgetsErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

  return (
    <>
      <PageHeader
        title="งบประมาณ"
        description="วงเงินต่อเดือนแยกตามหมวดหมู่ — ยอดใช้ไปคำนวณจากรายจ่ายที่ยืนยันแล้วของเดือนที่เลือก"
        action={
          <Button onClick={openAddForm} disabled={allCategoriesTaken}>
            <Plus className="size-4" />
            เพิ่มงบประมาณ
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

      {/* Month selector */}
      <div className="mb-4 flex justify-end">
        <Select
          value={monthStart}
          onValueChange={(value) => switchMonth(String(value))}
          items={months.map((m) => ({
            value: m,
            label: formatMonthLabel(m.slice(0, 7)),
          }))}
        >
          <SelectTrigger className="w-40" aria-label="เลือกเดือน">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((m) => (
              <SelectItem key={m} value={m}>
                {formatMonthLabel(m.slice(0, 7))}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {status === "loading" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index}>
              <CardContent className="space-y-3">
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-8 w-40" />
                <Skeleton className="h-2.5 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : status === "error" ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={<AlertTriangle className="size-8 text-destructive/70" />}
              title="โหลดงบประมาณไม่สำเร็จ"
              description={loadError ?? "กรุณาลองอีกครั้ง"}
            />
            <div className="flex flex-wrap justify-center gap-2 pb-2">
              <Button variant="outline" onClick={retryLoad}>
                ลองใหม่
              </Button>
              {CAN_FALLBACK_TO_BUDGET_MOCK ? (
                <Button variant="ghost" onClick={handleSwitchToMock}>
                  ใช้ข้อมูลตัวอย่าง (เฉพาะ Development)
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : budgets.length > 0 ? (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            {monthLabel} · งบรวม{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(totalLimit)}
            </span>{" "}
            · ใช้ไป{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(totalUsed)}
            </span>{" "}
            · คงเหลือ{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(totalLimit - totalUsed)}
            </span>
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {summaries.map((summary) => (
              <BudgetCard
                key={summary.category}
                category={summary.category}
                limit={summary.budgetAmount}
                used={summary.spentAmount}
                onEdit={() => {
                  const budget = budgets.find(
                    (b) => b.category === summary.category
                  );
                  if (budget) openEditForm(budget);
                }}
                onDelete={() => {
                  const budget = budgets.find(
                    (b) => b.category === summary.category
                  );
                  if (budget) setDeleting(budget);
                }}
              />
            ))}
          </div>
        </>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              icon={<PiggyBank className="size-8 text-muted-foreground/60" />}
              title={`ยังไม่มีงบประมาณของเดือน${monthLabel}`}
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
        monthStart={monthStart}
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
              )} ของเดือน${formatMonthLabel(deleting.monthStart.slice(0, 7))} หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
