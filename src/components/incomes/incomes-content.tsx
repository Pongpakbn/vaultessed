"use client";

// /incomes page data + interactions.
//
// Data source comes from useIncomesSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-incomes-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation. Failures keep the previous list and surface a
// readable Thai error; successes show a brief confirmation banner.

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  SearchX,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";

import { EmptyState } from "@/components/dashboard/recent-expenses";
import {
  buildMonthOptions,
  IncomeFilters,
} from "@/components/incomes/income-filters";
import { IncomeForm } from "@/components/incomes/income-form";
import { IncomeTable } from "@/components/incomes/income-table";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  CAN_FALLBACK_TO_INCOME_MOCK,
  incomesErrorMessage,
  useIncomesSource,
} from "@/hooks/use-incomes-source";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createIncome,
  deleteIncome,
  updateIncome,
} from "@/lib/data/incomes";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { sortIncomesByDateDesc } from "@/lib/finance-calc";
import { formatCurrency } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import type { Income, IncomeInput } from "@/types/finance";

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function IncomesContent() {
  const {
    mode,
    status,
    incomes,
    setIncomes,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useIncomesSource();
  const [actionError, setActionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);
  const [deleting, setDeleting] = useState<Income | null>(null);

  // Auto-hide the success feedback after a short moment.
  useEffect(() => {
    if (successMessage === null) return;
    const timer = setTimeout(() => setSuccessMessage(null), 2500);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const hasActiveFilters = typeFilter !== "all" || monthFilter !== "all";

  // ---------- Filtering (view only) ----------

  const filtered = useMemo(() => {
    return sortIncomesByDateDesc(
      incomes.filter(
        (income) =>
          (typeFilter === "all" || income.incomeType === typeFilter) &&
          (monthFilter === "all" ||
            income.incomeDate.slice(0, 7) === monthFilter)
      )
    );
  }, [incomes, typeFilter, monthFilter]);

  const monthOptions = useMemo(
    () => buildMonthOptions(incomes.map((income) => income.incomeDate)),
    [incomes]
  );

  const filteredTotal = filtered.reduce((sum, income) => sum + income.amount, 0);

  function resetFilters() {
    setTypeFilter("all");
    setMonthFilter("all");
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

  function openEditForm(income: Income) {
    setEditing(income);
    setFormOpen(true);
  }

  async function handleSubmit(values: IncomeInput) {
    setActionError(null);

    if (mode === "mock") {
      setIncomes((prev) =>
        editing
          ? prev.map((i) => (i.id === editing.id ? { ...i, ...values } : i))
          : [
              {
                ...values,
                source: "web",
                id: newId("inc"),
                userId: MOCK_USER_ID,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ]
      );
      setSuccessMessage(editing ? "แก้ไขรายการแล้ว (โหมดตัวอย่าง)" : "เพิ่มรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      if (editing) {
        const updated = await updateIncome(editing.id, values);
        if (updated) {
          setIncomes((prev) =>
            prev.map((i) => (i.id === updated.id ? updated : i))
          );
        }
        setSuccessMessage("บันทึกการแก้ไขเรียบร้อย");
      } else {
        const created = await createIncome(values);
        setIncomes((prev) => [created, ...prev]);
        setSuccessMessage("เพิ่มรายรับเรียบร้อย");
      }
    } catch (error) {
      setActionError(incomesErrorMessage(error));
      throw error; // let the form keep its entered values
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setActionError(null);

    if (mode === "mock") {
      setIncomes((prev) => prev.filter((i) => i.id !== deleting.id));
      setDeleting(null);
      setSuccessMessage("ลบรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      await deleteIncome(deleting.id);
      setIncomes((prev) => prev.filter((i) => i.id !== deleting.id));
      setDeleting(null);
      setSuccessMessage("ลบรายรับเรียบร้อย");
    } catch (error) {
      setActionError(incomesErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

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

      <IncomeFilters
        incomeType={typeFilter}
        onTypeChange={setTypeFilter}
        month={monthFilter}
        onMonthChange={setMonthFilter}
        monthOptions={monthOptions}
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
              title="โหลดรายรับไม่สำเร็จ"
              description={loadError ?? "กรุณาลองอีกครั้ง"}
            />
            <div className="flex flex-wrap justify-center gap-2 pb-2">
              <Button variant="outline" onClick={retryLoad}>
                ลองใหม่
              </Button>
              {CAN_FALLBACK_TO_INCOME_MOCK ? (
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
            <span className="font-bold text-success-strong">
              {formatCurrency(filteredTotal)}
            </span>
          </p>
          <IncomeTable
            incomes={filtered}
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
                  <TrendingUp className="size-8 text-muted-foreground/60" />
                )
              }
              title={
                hasActiveFilters
                  ? "ไม่พบรายการที่ตรงกับเงื่อนไข"
                  : "ยังไม่มีรายรับ"
              }
              description={
                hasActiveFilters
                  ? "ลองปรับตัวกรองใหม่"
                  : "กดปุ่มเพิ่มรายรับเพื่อเริ่มบันทึก"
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
            ? `ต้องการลบรายการ "${deleting.incomeType}" จำนวน ${formatCurrency(
                deleting.amount
              )} หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
