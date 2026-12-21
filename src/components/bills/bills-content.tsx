"use client";

// /bills page data + interactions.
//
// Data source comes from useBillsSource (real Supabase vs labelled
// mock demo) — see @/hooks/use-bills-source.
//
// No optimistic updates: the list only changes AFTER the database
// confirms a mutation (including the active toggle). Failures keep
// the previous list and surface a readable Thai error; successes show
// a brief confirmation toast.

import { useDemoMode } from "@/components/layout/demo-mode";
import { AlertCircleIcon, CalendarClockIcon, CheckCircleIcon, PlusIcon } from "@pongpakbn/icons";
import { EmptyBoxIllustration } from "@pongpakbn/illustrations";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { useEffect, useMemo, useState } from "react";
import { getBalanceSource } from "@/lib/data/financial-settings";
import { unlinkedCardBills } from "@/lib/card-bill-hint";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { useAccountScope } from "@/hooks/use-account-scope";
import { useAddIntent } from "@/hooks/use-add-intent";
import { useQueryFilter } from "@/hooks/use-query-filter";
import { AccountFilter } from "@/components/shared/account-filter";
import { sortAccounts } from "@/lib/account-kinds";
import { billsForAccount } from "@/lib/wallet";

import { BillPaymentDialog } from "@/components/bills/bill-payment-dialog";
import { BillForm } from "@/components/bills/bill-form";
import { BillHistoryDialog } from "@/components/bills/bill-history-dialog";
import { BillTable } from "@/components/bills/bill-table";
import { InstallmentPlansContent } from "@/components/bills/installment-plans-content";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  ListErrorCard,
  ListLoadingCard,
  newId,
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
  toggleRecurringBill,
  updateRecurringBill,
} from "@/lib/data/recurring-bills";
import { useAuth } from "@/components/providers/auth-provider";
import { sortBillsByUrgency, summarizeBills } from "@/lib/bill-summary";
import { formatCurrency } from "@/lib/format";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { notify } from "@/lib/notify";
import type { BillInput, RecurringBill } from "@/types/finance";

export function BillsContent() {
  const {
    mode,
    status,
    bills: allBills,
    setBills,
    loadError,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useBillsSource();
  // sample data → the shell shows the demo banner (one place, every page)
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringBill | null>(null);
  const [deleting, setDeleting] = useState<RecurringBill | null>(null);
  /** Bill whose active toggle is being written (row switch disabled). */
  const [togglingId, setTogglingId] = useState<string | null>(null);
  /** Bill occurrence awaiting the "paid" confirmation dialog. */
  const [paying, setPaying] = useState<{ bill: RecurringBill; dueDate: string } | null>(null);
  const [historyFor, setHistoryFor] = useState<RecurringBill | null>(null);
  // The status switch is part of the URL (?filter=), so Back and shared links restore it.
  const [rawFilter, setFilter] = useQueryFilter<"all" | "active" | "paused">("filter", "all");
  const filter = rawFilter === "active" || rawFilter === "paused" ? rawFilter : "all";

  // Only with the balance taken from accounts: a card bill that is not linked to its card is set aside twice.
  const [accountsMode, setAccountsMode] = useState(false);
  const [cardHintHidden, setCardHintHidden] = useState(() => { try { return typeof window !== "undefined" && window.localStorage.getItem("vaultessed:card-bill-hint") === "off"; } catch { return false; } });
  useEffect(() => {
    if (mode !== "real") return;
    let active = true;
    getBalanceSource().then(source => { if (active) setAccountsMode(source === "accounts"); }, () => undefined);
    return () => { active = false; };
  }, [mode]);
  const cardLooking = accountsMode && !cardHintHidden ? unlinkedCardBills(allBills) : [];
  // With an account picked in the filter (?account=) only its bills and plans show.
  const { accounts: knownAccounts } = useEntryAccounts(true);
  const [accountParam, setAccountParam] = useAccountScope();
  const scoped = accountParam !== "all" ? knownAccounts.find(a => a.id === accountParam) ?? null : null;
  const bills = scoped ? billsForAccount(allBills, scoped.id) : allBills;
  const now = useMemo(() => new Date(), []);
  const activeBills = bills.filter((bill) => bill.isActive);
  const sorted = sortBillsByUrgency(bills, now).filter(bill => filter === "all" || bill.isActive === (filter === "active"));
  // Back to page 1 when the status or the account filter changes.
  const pagination = usePagination(sorted, `${filter}|${scoped?.id ?? "all"}`);
  const totals = summarizeBills(bills, now);
  const accountFilterShown = knownAccounts.filter(a => !a.archivedAt).length >= 2;

  // ---------- CRUD (state changes only AFTER a successful request) ----------

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }

  // The mobile + button arrives as /bills?add=1.
  useAddIntent(openAddForm);

  function openEditForm(bill: RecurringBill) {
    setEditing(bill);
    setFormOpen(true);
  }

  async function handleSubmit(values: BillInput) {
    if (mode === "mock") {
      setBills((prev) =>
        editing
          ? prev.map((b) => (b.id === editing.id ? { ...b, ...values } : b))
          : [
              { ...values, id: newId("bill"), userId: MOCK_USER_ID },
              ...prev,
            ]
      );
      notify.success(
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
        notify.success("บันทึกการแก้ไขเรียบร้อย");
      } else {
        const created = await createRecurringBill(values);
        setBills((prev) => [...prev, created]);
        notify.success("เพิ่มบิลประจำเรียบร้อย");
      }
    } catch (error) {
      notify.error(billsErrorMessage(error));
      throw error; // let the form keep its entered values
    }
  }

  async function handleToggleActive(bill: RecurringBill, isActive: boolean) {
    if (togglingId) return; // one toggle write at a time

    if (mode === "mock") {
      setBills((prev) =>
        prev.map((b) => (b.id === bill.id ? { ...b, isActive } : b))
      );
      notify.success(isActive ? `เปิดติดตาม "${bill.name}" แล้ว (โหมดตัวอย่าง)` : `พักติดตาม "${bill.name}" แล้ว (โหมดตัวอย่าง)`);
      return;
    }

    setTogglingId(bill.id);
    try {
      const updated = await toggleRecurringBill(bill.id, isActive);
      setBills((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
      notify.success(
        isActive ? `เปิดติดตาม "${updated.name}" แล้ว` : `พักติดตาม "${updated.name}" แล้ว`
      );
    } catch (error) {
      notify.error(billsErrorMessage(error));
    } finally {
      setTogglingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;

    if (mode === "mock") {
      setBills((prev) => prev.filter((b) => b.id !== deleting.id));
      setDeleting(null);
      notify.success("ลบบิลแล้ว (โหมดตัวอย่าง)");
      return;
    }

    try {
      await deleteRecurringBill(deleting.id);
      setBills((prev) => prev.filter((b) => b.id !== deleting.id));
      setDeleting(null);
      notify.success("ลบบิลประจำเรียบร้อย");
    } catch (error) {
      notify.error(billsErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

  return (
    <>
      <PageHeader
        title="บิล"
        description="บิลประจำและแผนผ่อน เรียงจากที่ต้องจ่ายก่อน"
        action={
          <Button onClick={openAddForm}>
            <PlusIcon className="size-4" />
            เพิ่มบิลประจำ
          </Button>
        }
      />

      {cardLooking.length ? <div role="note" className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-container-md border bg-surface-card p-4 text-sm">
        <p className="min-w-0 flex-1">ถ้า {cardLooking.map(b => `“${b.name}”`).join(" ")} คือค่าบัตรเครดิต ให้ผูกกับบัตรในหน้าแก้ไขบิล ไม่งั้นยอดใช้ได้จะถูกหักซ้ำ เพราะหนี้บัตรลดยอดรวมจากบัญชีไปแล้ว</p>
        <Button variant="outline" size="sm" onClick={() => { setCardHintHidden(true); try { window.localStorage.setItem("vaultessed:card-bill-hint", "off"); } catch { /* ignore */ } }}>ปิดคำเตือน</Button>
      </div> : null}
      {status === "ready" && bills.length > 0 ? <div className="mb-5 space-y-4">
        <StatGrid>
          <StatCard label="ค้างจากก่อนเดือนนี้" icon={<AlertCircleIcon />} value={<RollingCounter value={totals.overdueBeforeMonth} />} hint={totals.overdueBeforeMonth > 0 ? "ควรบันทึกจ่ายก่อน" : "ไม่มีบิลค้าง"} />
          <StatCard label="งวดเดือนนี้ที่ยังไม่จ่าย" icon={<CalendarClockIcon />} value={<RollingCounter value={totals.unpaidThisMonth} />} hint={`เปิดติดตาม ${activeBills.length} จาก ${bills.length} บิล · ใช้ยอดประมาณการ`} />
          <StatCard label="จ่ายแล้วเดือนนี้" icon={<CheckCircleIcon />} value={<RollingCounter value={totals.paidThisMonth} />} hint={`เฉลี่ยต่อเดือน ${formatCurrency(totals.averageMonthly)} (รวมบิลรายปีและรายสัปดาห์)`} />
        </StatGrid>
      </div> : null}
      {/* One filter row under the summary: the account (when there are two or more) and the status switch. */}
      {accountFilterShown || (status === "ready" && bills.length > 0) ? <div className="mb-4 flex flex-wrap items-center gap-3">
        {accountFilterShown ? <AccountFilter className="sm:w-64" accounts={sortAccounts(knownAccounts)} value={scoped ? scoped.id : "all"} onChange={setAccountParam} /> : null}
        {status === "ready" && bills.length > 0 ? <SegmentedControl label="กรองสถานะบิล" value={filter} onChange={setFilter} options={[["all", "ทั้งหมด"], ["active", "เปิดติดตาม"], ["paused", "พักติดตาม"]] as const} /> : null}
      </div> : null}
      {status === "loading" ? (
        <ListLoadingCard rows={5} />
      ) : status === "error" ? (
        <ListErrorCard
          title="โหลดบิลประจำไม่สำเร็จ"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_BILL_MOCK ? switchToMock : undefined}
        />
      ) : bills.length > 0 ? (
        <DataTableCard
          title="บิล"
          icon={<CalendarClockIcon />}
          summary={
            <>
              เปิดติดตาม {activeBills.length} จาก {bills.length} บิล · เฉลี่ยต่อเดือน{" "}
              <span className="font-medium text-text-primary">
                {formatCurrency(totals.averageMonthly)}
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
          {sorted.length === 0 ? <EmptyState size="sm" variant="no-results" title="ไม่มีบิลในสถานะนี้" /> : null}
          <TablePagination pagination={pagination} />
        </DataTableCard>
      ) : (
        <Card>
          <CardContent>
            <EmptyState
              icon={<CalendarClockIcon className="size-6 text-text-secondary" aria-hidden="true" />}
              illustration={<EmptyBoxIllustration />}
              title="ยังไม่มีบิลประจำ"
              description="เพิ่มบิลที่ต้องจ่ายซ้ำทุกเดือน เช่น ค่าเช่า ค่าไฟ แล้วระบบจะเตือนก่อนถึงกำหนด"
              action={<Button variant="outline" onClick={openAddForm}>เพิ่มบิลประจำ</Button>}
            />
          </CardContent>
        </Card>
      )}

      <InstallmentPlansContent key={mode} demo={mode === "mock"} accountId={scoped?.id ?? null} />
      {paying ? <BillPaymentDialog key={paying.bill.id + paying.dueDate}
        bill={paying.bill} dueDate={paying.dueDate} demo={mode === "mock"}
        onClose={() => setPaying(null)} onSaved={() => {
          setBills(prev => prev.map(b => b.id === paying.bill.id ? { ...b, lastPaidDueDate: paying.dueDate } : b));
          notify.success(mode === "mock" ? "บันทึกจ่ายแล้ว (โหมดตัวอย่าง)" : "บันทึกจ่ายแล้ว");
        }} /> : null}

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

      {formOpen && <BillForm
        key={editing?.id ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        bill={editing}
        onSubmit={handleSubmit}
      />}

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
              )} ต่องวด หรือไม่? การลบไม่สามารถย้อนกลับได้`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
