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

import { useDemoMode } from "@/components/layout/demo-mode";
import { PlusIcon, TagsIcon } from "@pongpakbn/icons";
import { EmptyBoxIllustration } from "@pongpakbn/illustrations";
import { UsageMeter } from "@pongpakbn/ui";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { BUDGET_STATUS_LABEL, BudgetCard } from "@/components/budgets/budget-card";
import { ContextMeter, type ContextMeterSegment } from "@/components/shared/context-meter";
import { BudgetForm } from "@/components/budgets/budget-form";
import { PageHeader } from "@/components/layout/page-header";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import {
  ListErrorCard,
  newId,
} from "@/components/shared/list-page";
import {
  budgetsErrorMessage,
  CAN_FALLBACK_TO_BUDGET_MOCK,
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
  getBudgets,
  copyPreviousMonthBudgets,
  deleteBudget,
  updateBudget,
} from "@/lib/data/budgets";
import { CATEGORIES } from "@/lib/constants";
import { getBudgetStatus, recentMonthOptions } from "@/lib/finance-calc";
import { BUDGET_STATUS_TONE } from "@/lib/status-tone";
import { useAddIntent } from "@/hooks/use-add-intent";
import { useAuth } from "@/components/providers/auth-provider";
import { formatCurrency, formatMonthLabel, formatCategory } from "@/lib/format";
import { formatCycleRangeLabel } from "@/lib/payday-cycle";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { getDemoLedger } from "@/lib/demo-ledger";
import { notify } from "@/lib/notify";
import type { Budget, BudgetInput } from "@/types/finance";
import { plural } from "@/lib/plural";

export function BudgetsContent() {
  const {
    mode,
    status,
    monthStart,
    switchMonth,
    budgets,
    setDemoBudgets,
    summaries,
    cycle,
    loadError,
    reload,
    retryLoad,
    switchToMock,
    switchToReal,
  } = useBudgetsSource();
  // sample data → the shell shows the demo banner (one place, every page)
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [deleting, setDeleting] = useState<Budget | null>(null);
  const [copyRows, setCopyRows] = useState<Budget[] | null>(null);
  const [copyLoading, setCopyLoading] = useState(false);

  const months = useMemo(() => recentMonthOptions(), []);
  const monthLabel = formatMonthLabel(monthStart.slice(0, 7));

  // Summaries carry the same totals — use them for the header line so
  // the numbers always match the cards.
  const totalLimit = summaries.reduce((sum, s) => sum + s.budgetAmount, 0);
  const totalUsed = summaries.reduce((sum, s) => sum + s.spentAmount, 0);
  // Each category's spending as a slice of the month's total budget, in the colour of its own budget status (the same as the
  // card's badge). Refunds (negative spend) have no width.
  const categorySegments: ContextMeterSegment[] = summaries.filter(s => s.spentAmount > 0).map(s => {
    const budgetStatus = getBudgetStatus(s.budgetAmount > 0 ? (s.spentAmount / s.budgetAmount) * 100 : 0);
    return { id: s.category, label: formatCategory(s.category), value: s.spentAmount, tone: BUDGET_STATUS_TONE[budgetStatus], hint: BUDGET_STATUS_LABEL[budgetStatus] };
  });

  const takenCategories = budgets.map((b) => b.category);
  const allCategoriesTaken = takenCategories.length >= CATEGORIES.length;
  const previousMonth = new Date(Date.UTC(Number(monthStart.slice(0, 4)), Number(monthStart.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10);

  async function previewCopy() {
    if (copyLoading || status !== "ready") return;
    setCopyLoading(true);
    try {
      const source = mode === "mock" ? getDemoLedger().budgets.filter(b => b.monthStart === previousMonth) : await getBudgets(previousMonth);
      const missing = source.filter(b => !takenCategories.includes(b.category));
      if (!missing.length) notify.info(source.length ? "These categories already have a budget this month. Nothing to copy" : "Last month has no budgets to copy");
      else setCopyRows(missing);
    } catch (error) { notify.error(budgetsErrorMessage(error)); }
    finally { setCopyLoading(false); }
  }

  async function confirmCopy() {
    if (!copyRows) return;
    try {
      if (mode === "mock") {
        const next = [...budgets, ...copyRows.filter(b => !takenCategories.includes(b.category)).map(b => ({ ...b, id: newId("budget"), monthStart }))];
        setDemoBudgets(next);
        notify.success(`${plural(copyRows.length, "budget")} copied (demo mode)`);
      } else {
        const inserted = await copyPreviousMonthBudgets(monthStart);
        notify.success(`${plural(inserted, "budget")} copied. Existing budgets were not changed`); reload();
      }
    } catch (error) { notify.error(budgetsErrorMessage(error)); throw error; }
  }

  // ---------- CRUD (state changes only AFTER a successful request) ----------

  function openAddForm() {
    setEditing(null);
    setFormOpen(true);
  }
  // The mobile + button arrives as /budgets?add=1.
  useAddIntent(() => { if (!allCategoriesTaken) openAddForm(); });

  function openEditForm(budget: Budget) {
    setEditing(budget);
    setFormOpen(true);
  }

  async function handleSubmit(values: BudgetInput) {
    if (mode === "mock") {
      const next = editing
        ? budgets.map((b) =>
            b.id === editing.id ? { ...b, ...values } : b
          )
        : [
            { ...values, id: newId("budget"), userId: MOCK_USER_ID },
            ...budgets,
          ];
      setDemoBudgets(next);
      notify.success(
        editing ? "Budget updated (demo mode)" : "Budget added (demo mode)"
      );
      return;
    }

    try {
      if (editing) {
        await updateBudget(editing.id, values);
        notify.success("Changes saved");
      } else {
        await createBudget(values);
        notify.success("Budget added");
      }
      reload(); // refetch after the database confirmed
    } catch (error) {
      // A duplicate category surfaces from the DB UNIQUE as the
      // "duplicate" error kind with its own Thai message.
      notify.error(budgetsErrorMessage(error));
      throw error;
    }
  }

  async function confirmDelete() {
    if (!deleting) return;

    if (mode === "mock") {
      const next = budgets.filter((b) => b.id !== deleting.id);
      setDemoBudgets(next);
      setDeleting(null);
      notify.success("Budget deleted (demo mode)");
      return;
    }

    try {
      await deleteBudget(deleting.id);
      setDeleting(null);
      notify.success("Budget deleted");
      reload();
    } catch (error) {
      notify.error(budgetsErrorMessage(error));
      throw error; // dialog stays open on failure
    }
  }

  // ---------- Render ----------

  const totalPercent = totalLimit > 0 ? (totalUsed / totalLimit) * 100 : 0;

  return (
    <>
      <PageHeader
        title="Budgets"
        description="Monthly limits by category. The amount used comes from confirmed expenses"
        action={
          <Button onClick={openAddForm} disabled={allCategoriesTaken}>
            <PlusIcon className="size-4" />
            Add budget
          </Button>
        }
      />

      {/* The month sits in a filter row under the header, as on the expenses and incomes pages. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select
          prefix="Month"
          disabled={copyLoading || copyRows !== null || formOpen}
          value={monthStart}
          onValueChange={(value) => switchMonth(String(value))}
          items={months.map((m) => ({
            value: m,
            label: formatMonthLabel(m.slice(0, 7)),
          }))}
        >
          <SelectTrigger className="w-full sm:w-48" aria-label="Choose month">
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
        {budgets.length > 0 ? <Button variant="outline" onClick={previewCopy} disabled={copyLoading || status !== "ready" || allCategoriesTaken}>{copyLoading ? "Loading…" : "Copy from last month"}</Button> : null}
      </div>

      {status === "loading" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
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
        <ListErrorCard
          title="Could not load budgets"
          description={loadError}
          onRetry={retryLoad}
          onUseMock={CAN_FALLBACK_TO_BUDGET_MOCK ? switchToMock : undefined}
        />
      ) : budgets.length > 0 ? (
        <>
          <section aria-label={`Budget summary for ${monthLabel}`} className="mb-5 rounded-container-md border bg-surface-card p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs text-text-secondary">Used in {monthLabel} · cycle {formatCycleRangeLabel(cycle)}</p>
                <p className="mt-1 text-heading-md tabular-nums">
                  <RollingCounter value={totalUsed} />
                  <span className="text-sm font-normal text-text-secondary"> of {formatCurrency(totalLimit)}</span>
                </p>
              </div>
              <p className={totalLimit - totalUsed < 0 ? "text-sm font-medium text-feedback-danger-foreground" : "text-sm text-text-secondary"}>
                {categorySegments.length ? `${Math.round(totalPercent)}% used · ` : ""}{totalLimit - totalUsed < 0 ? `${formatCurrency(totalUsed - totalLimit)} over the total budget` : `${formatCurrency(totalLimit - totalUsed)} left`}
              </p>
            </div>
            {/* One bar: split by category once there is spending to split, else the plain meter. */}
            {categorySegments.length ? <ContextMeter className="mt-4" label="Share of the total budget used by each category" segments={categorySegments} total={totalLimit > 0 ? totalLimit : undefined} />
              : <div className="mt-4"><UsageMeter label={totalPercent < 0 ? "Net refund" : "Used"} value={totalPercent} max={100} /></div>}
            <p className="mt-3 text-xs text-text-secondary">Covers only categories with a budget, after refunds received this month. This is not your account balance</p>
          </section>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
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
              icon={<TagsIcon className="size-6 text-text-secondary" aria-hidden="true" />}
              illustration={<EmptyBoxIllustration />}
              title={`No budgets for ${monthLabel} yet`}
              description="Set monthly budgets to keep spending in each category under control"
              action={<div className="flex flex-wrap justify-center gap-2"><Button variant="outline" onClick={previewCopy} disabled={copyLoading}>{copyLoading ? "Loading…" : "Copy from last month"}</Button><Button variant="outline" onClick={openAddForm}>Add budget</Button></div>}
            />
          </CardContent>
        </Card>
      )}

      {/* The full-category lock applies to ADDING only — editing an
          existing budget must always open. */}
      <ConfirmActionDialog open={copyRows !== null} onOpenChange={open => { if (!open) setCopyRows(null); }} title="Copy last month’s budgets" description={`Copy ${plural(copyRows?.length ?? 0, "budget")} from ${formatMonthLabel(previousMonth.slice(0, 7))} to ${monthLabel}: ${copyRows?.map(b => `${formatCategory(b.category)} ${formatCurrency(b.amount)}`).join(" · ") ?? ""}. Budgets you already set will not be changed`} confirmLabel="Copy budgets" busyLabel="Copying…" onConfirm={confirmCopy} />
      {formOpen && <BudgetForm
        key={`${editing?.id ?? "new"}:${monthStart}`}
        open={formOpen && (!allCategoriesTaken || editing !== null)}
        onOpenChange={setFormOpen}
        budget={editing}
        takenCategories={takenCategories}
        monthStart={monthStart}
        onSubmit={handleSubmit}
      />}

      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title="Delete budget"
        description={
          deleting
            ? `Delete the ${formatCategory(deleting.category)} budget of ${formatCurrency(deleting.amount)} for ${formatMonthLabel(deleting.monthStart.slice(0, 7))}? This cannot be undone`
            : ""
        }
        onConfirm={confirmDelete}
      />
    </>
  );
}
