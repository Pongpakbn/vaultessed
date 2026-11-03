"use client";

// /incomes page data + interactions.
//
// Data source comes from useIncomesSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-incomes-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation. Failures keep the previous list and surface a
// readable Thai error; successes show a brief confirmation toast.

import { useMemo, useState } from "react";
import Link from "next/link";
import { ActionFeedback } from "@/components/shared/action-feedback";
import { TransactionAnalysisDialog } from "@/components/shared/transaction-analysis-dialog";
import { incomeCategory } from "@/lib/transaction-analysis";
import { isStatementRecord } from "@/lib/statement-record";
import { Download, Plus, SearchX, TrendingUp } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import {
  buildMonthOptions,
  IncomeFilters,
} from "@/components/incomes/income-filters";
import { IncomeForm } from "@/components/incomes/income-form";
import { IncomeTable } from "@/components/incomes/income-table";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  DemoBanner,
  ListErrorCard,
  ListLoadingCard,
  newId,
} from "@/components/shared/list-page";
import { DataTableCard } from "@/components/shared/data-table-card";
import { TablePagination } from "@/components/shared/table-pagination";
import {
  CAN_FALLBACK_TO_INCOME_MOCK,
  incomesErrorMessage,
  useIncomesSource,
} from "@/hooks/use-incomes-source";
import { usePagination } from "@/hooks/use-pagination";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  createIncome,
  deleteIncome,
  updateIncome,
} from "@/lib/data/incomes";
import { downloadCsv, incomesCsv } from "@/lib/csv-export";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { sortIncomesByDateDesc } from "@/lib/finance-calc";
import { formatCurrency } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { notify } from "@/lib/notify";
import type { Income, IncomeInput } from "@/types/finance";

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

  const [typeFilter, setTypeFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [feedback, setFeedback] = useState("");
  const [savedId, setSavedId] = useState("");
  const [savedRevision, setSavedRevision] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);
  const [analyzing, setAnalyzing] = useState<Income | null>(null);
  const [deleting, setDeleting] = useState<Income | null>(null);

  const hasActiveFilters = typeFilter !== "all" || monthFilter !== "all";

  // ---------- Filtering (view only) ----------

  const filtered = useMemo(() => {
    return sortIncomesByDateDesc(
      incomes.filter(
        (income) =>
          (typeFilter === "all" || incomeCategory(income) === typeFilter) &&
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
  const pagination = usePagination(filtered, `${typeFilter}|${monthFilter}|${savedId}|${savedRevision}`, filtered.findIndex(row => row.id === savedId));

  function resetFilters() {
    setTypeFilter("all");
    setMonthFilter("all");
  }

  // ---------- CRUD (state changes only AFTER a successful request) ----------

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEditForm(income: Income) {
    if (isStatementRecord(income)) return;
    setEditing(income);
    setFormOpen(true);
  }

  function revealSaved(id: string) {
    resetFilters(); setSavedId(id); setSavedRevision(n => n + 1); setFeedback("บันทึกรายรับแล้ว · แสดงรายการที่บันทึกล่าสุดในตาราง");
  }

  async function handleSubmit(values: IncomeInput) {
    if (mode === "mock") {
      const mockId = editing?.id ?? newId("inc");
      setIncomes((prev) =>
        editing
          ? prev.map((i) => (i.id === editing.id ? { ...i, ...values } : i))
          : [
              {
                ...values,
                source: "web",
                id: mockId,
                userId: MOCK_USER_ID,
                createdAt: new Date().toISOString(),
              },
              ...prev,
            ]
      );
      revealSaved(mockId);
      notify.success(editing ? "แก้ไขรายการแล้ว (โหมดตัวอย่าง)" : "เพิ่มรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      if (editing) {
        const updated = await updateIncome(editing.id, values);
        if (updated) {
          setIncomes((prev) =>
            prev.map((i) => (i.id === updated.id ? { ...updated, analysis: i.analysis } : i))
          );
        }
        revealSaved(editing.id);
        notify.success("บันทึกการแก้ไขเรียบร้อย");
      } else {
        const created = await createIncome(values);
        setIncomes((prev) => [created, ...prev]);
        revealSaved(created.id);
        notify.success("เพิ่มรายรับเรียบร้อย");
      }
    } catch (error) {
      throw new Error(incomesErrorMessage(error)); // confirmation keeps values and shows inline error
    }
  }

  async function confirmDelete() {
    if (!deleting) return;

    if (mode === "mock") {
      setIncomes((prev) => prev.filter((i) => i.id !== deleting.id));
      setDeleting(null);
      setFeedback("ลบรายการแล้ว · รายการและยอดรวมอัปเดตแล้ว");
      notify.success("ลบรายการแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      await deleteIncome(deleting.id);
      setIncomes((prev) => prev.filter((i) => i.id !== deleting.id));
      setDeleting(null);
      setFeedback("ลบรายการแล้ว · รายการและยอดรวมอัปเดตแล้ว");
      notify.success("ลบรายรับเรียบร้อย");
    } catch (error) {
      notify.error(incomesErrorMessage(error));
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
          <div className="flex flex-wrap gap-2">
            <Link href="/accounts" className={buttonVariants({ variant: "outline" })}>บัญชีและเงินโอน</Link>
            <Link href="/statements" className={buttonVariants({ variant: "outline" })}>นำเข้า Statement</Link>
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  `incomes-${monthFilter}.csv`,
                  incomesCsv(filtered)
                )
              }
              disabled={status !== "ready" || filtered.length === 0}
            >
              <Download className="size-4" />
              ส่งออก CSV
            </Button>
            <Button onClick={openAddForm}>
              <Plus className="size-4" />
              เพิ่มรายรับ
            </Button>
          </div>
        }
      />

      {mode === "mock" ? (
        <DemoBanner
          message="การเปลี่ยนแปลงจะไม่ถูกบันทึกลงฐานข้อมูลจริง"
          onSwitchToReal={isSupabaseConfigured ? switchToReal : undefined}
        />
      ) : null}

      <ActionFeedback message={feedback} />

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
        <ListLoadingCard rows={6} />
      ) : status === "error" ? (
        <ListErrorCard
          title="โหลดรายรับไม่สำเร็จ"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_INCOME_MOCK ? switchToMock : undefined}
        />
      ) : filtered.length > 0 ? (
        <DataTableCard
          summary={
            <>
              พบ {filtered.length} รายการ · เงินเข้ารวมตามรายการ{" "}
              <span className="font-bold text-success-strong">
                {formatCurrency(filteredTotal)}
              </span>
            </>
          }
        >
          <IncomeTable
            incomes={pagination.rows}
            onEdit={openEditForm}
            onDelete={setDeleting}
            onAnalyze={setAnalyzing}
          />
          <TablePagination pagination={pagination} />
        </DataTableCard>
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

      {formOpen && <IncomeForm
        key={editing?.id ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        income={editing}
        onSubmit={handleSubmit}
      />}

      {analyzing && <TransactionAnalysisDialog key={analyzing.id} row={analyzing} direction="income" demo={mode === "mock"} onClose={() => setAnalyzing(null)} onSaved={message => { resetFilters(); setSavedId(analyzing.id); setSavedRevision(n => n + 1); setFeedback(message); retryLoad(); }} />}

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
