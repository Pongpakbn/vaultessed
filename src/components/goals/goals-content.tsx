"use client";

import { goalInputSchema, moneyMoveRefusal, type GoalPatch } from "@/domain/schemas/goals";
import { hasAtMostTwoDecimals } from "@/lib/money";
import { BookmarkIcon, EditIcon, FlagIcon, MinusIcon, PlusIcon, TrashIcon } from "@pongpakbn/icons";
import { SavingsIllustration } from "@pongpakbn/illustrations";
import { ActionMenu, Alert, AmountInput, Field, UsageMeter } from "@pongpakbn/ui";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";

import { GoalForm } from "@/components/goals/goal-form";
import { PageHeader } from "@/components/layout/page-header";
import { useAuth } from "@/components/providers/auth-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { RollingCounter } from "@/components/shared/rolling-counter";
import { ContextMeter, type ContextMeterSegment } from "@/components/shared/context-meter";
import { Card, CardContent } from "@/components/ui/card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDemoMode } from "@/components/layout/demo-mode";
import { useAddIntent } from "@/hooks/use-add-intent";
import { ListErrorCard } from "@/components/shared/list-page";
import { useConfirmedAction } from "@/hooks/use-confirmed-action";
import { useExpensesSource } from "@/hooks/use-expenses-source";
import { goalsKeys, useGoalsQuery } from "@/hooks/use-goals";
import { todayInBangkok } from "@/lib/dates";
import { monthlySeries } from "@/lib/finance-calc";
import { calculateEmergencyRunway } from "@/lib/finance/net-worth";
import {
  createSavingsGoal, deleteSavingsGoal, getSavingsGoals, goalChanges, GoalsMigrationMissingError, moveSavingsGoalMoney, setSavingsGoalArchived, updateSavingsGoal, type SavingsGoalInput,
} from "@/lib/data/savings-goals";
import { formatCurrency, formatDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import { goalProgress } from "@/lib/savings-goal-progress";
import type { SavingsGoal } from "@/types/finance";
import { plural } from "@/lib/plural";

// Sample mode: in-memory goals, reset on reload (same approach as the demo ledger and demo accounts).
let demoGoals: SavingsGoal[] = [
  { id: "goal-demo-1", name: "Emergency fund, 3 months", targetAmount: 60_000, savedAmount: 27_500, targetDate: null, isArchived: false },
  { id: "goal-demo-2", name: "Trip to Japan", targetAmount: 45_000, savedAmount: 12_000, targetDate: `${Number(todayInBangkok().slice(0, 4)) + 1}-04-01`, isArchived: false },
];
const demoApi = {
  list: async () => demoGoals,
  create: async (input: SavingsGoalInput) => { demoGoals = [...demoGoals, { id: `goal-demo-${crypto.randomUUID().slice(0, 8)}`, ...input, isArchived: false }]; },
  update: async (id: string, changes: GoalPatch) => { demoGoals = demoGoals.map(g => g.id === id ? { ...g, ...changes } : g); },
  moveMoney: async (id: string, amount: number) => {
    demoGoals = demoGoals.map(g => {
      if (g.id !== id) return g;
      const savedAmount = (Math.round(g.savedAmount * 100) + Math.round(amount * 100)) / 100;
      if (!goalInputSchema.shape.savedAmount.safeParse(savedAmount).success) throw new Error(moneyMoveRefusal(g.savedAmount, amount));
      return { ...g, savedAmount };
    });
  },
  archive: async (id: string, isArchived: boolean) => { demoGoals = demoGoals.map(g => g.id === id ? { ...g, isArchived } : g); },
  remove: async (id: string) => { demoGoals = demoGoals.filter(g => g.id !== id); },
};
const realApi = { list: getSavingsGoals, create: createSavingsGoal, update: updateSavingsGoal, moveMoney: moveSavingsGoalMoney, archive: setSavingsGoalArchived, remove: deleteSavingsGoal };

type LoadState = "loading" | "ready" | "error" | "migration";

export function GoalsContent() {
  const { user, ready, authConfigured } = useAuth();
  const demo = ready && !user && !authConfigured;
  // Sample goals → the shell shows the demo banner, as on the other pages.
  useDemoMode(demo);
  const api = demo ? demoApi : realApi;
  const [view, setView] = useState<"active" | "archived">("active");
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [moving, setMoving] = useState<{ goalId: string; direction: MoveDirection } | null>(null);
  const confirmation = useConfirmedAction();
  const today = todayInBangkok();
  const { expenses: allExpenses } = useExpensesSource("all");
  const avgMonthlyExpense = useMemo(() => {
    const series = monthlySeries([], allExpenses).filter(m => m.expense > 0).slice(-3);
    if (!series.length) return 0;
    return Math.round((series.reduce((sum, m) => sum + m.expense, 0) / series.length) * 100) / 100;
  }, [allExpenses]);

  // Cached by TanStack Query: leaving the page and coming back shows the last list at once and refreshes it quietly.
  const queryClient = useQueryClient();
  const query = useGoalsQuery(api.list, { demo, enabled: ready && (!!user || demo) });
  const goals = query.data ?? [];
  const state: LoadState = query.isError ? (query.error instanceof GoalsMigrationMissingError ? "migration" : "error") : query.data ? "ready" : "loading";
  const load = useCallback(() => queryClient.invalidateQueries({ queryKey: goalsKeys.all }), [queryClient]);

  async function save(input: SavingsGoalInput) {
    try {
      if (editing) await api.update(editing.id, goalChanges(editing, input)); else await api.create(input);
    } catch (cause) {
      // The save may be refused because the list is out of date: reopening the form must start from the current amount.
      void load();
      throw cause;
    }
    notify.success(editing ? "Goal updated" : "Goal added");
    await load();
  }

  async function moveMoney(goalId: string, amount: number) {
    try {
      await api.moveMoney(goalId, amount);
    } catch (cause) {
      // Refused, or the answer was lost: show the amount the goal really has now in the open dialog.
      void load();
      throw cause;
    }
    notify.success("Goal amount saved");
    await load();
  }

  const movingGoal = goals.find(g => g.id === moving?.goalId);
  const visible = goals.filter(g => (view === "archived") === g.isArchived);
  const active = goals.filter(g => !g.isArchived);
  const totalTarget = active.reduce((s, g) => s + Math.round(g.targetAmount * 100), 0) / 100;
  const totalSaved = active.reduce((s, g) => s + Math.round(g.savedAmount * 100), 0) / 100;
  const canAdd = state === "ready";
  const GOAL_TONES: ContextMeterSegment["tone"][] = ["brand", "info", "success", "warning", "neutral"];
  const goalSegments: ContextMeterSegment[] = active.filter(g => g.savedAmount > 0).map((g, i) => ({ id: g.id, label: g.name, value: g.savedAmount, tone: GOAL_TONES[i % GOAL_TONES.length] }));
  const overallPercent = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;
  const remaining = Math.max(0, Math.round((totalTarget - totalSaved) * 100) / 100);
  // The mobile + button arrives as /goals?add=1.
  useAddIntent(() => { if (canAdd) { setEditing(null); setFormOpen(true); } });

  return <>
    <PageHeader
      title="Savings goals"
      description={state === "ready" && active.length ? `${formatCurrency(totalSaved)} saved of ${formatCurrency(totalTarget)} across ${plural(active.length, "goal")}` : "Set how much you want to save and see what it takes each month"}
      action={<Button disabled={!canAdd} onClick={() => { setEditing(null); setFormOpen(true); }}><PlusIcon className="size-4" aria-hidden="true" />Add goal</Button>}
    />

    {!ready || state === "loading" ? <div role="status" aria-busy="true" aria-label="Loading goals" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {[0, 1, 2].map(i => <div key={i} className="space-y-3 rounded-container-md border bg-surface-card p-5"><Skeleton className="h-5 w-32" /><Skeleton className="h-8 w-40" /><Skeleton className="h-2.5 w-full" /><Skeleton className="h-4 w-24" /></div>)}
    </div>
      : !user && !demo ? <p className="text-sm">Sign in to manage your savings goals</p>
      : state === "migration" ? <MigrationNotice />
      : state === "error" ? <ListErrorCard title="Could not load goals" description="Check your connection and try again" onRetry={() => void query.refetch()} />
      : <>
        {/* Shown as soon as there is any goal, not only once one is archived: the archive is discoverable, and archiving the
            first goal doesn't make the switch appear and push the page down. */}
        {goals.length ? <SegmentedControl label="Show goals" className="mb-4" value={view} onChange={setView} options={[["active", "Saving", { count: goals.filter(g => !g.isArchived).length }], ["archived", "Closed", { count: goals.filter(g => g.isArchived).length }]] as const} /> : null}
        {state === "ready" && active.length > 0 && view === "active" ? <section aria-label="Savings goals summary" className="mb-4 rounded-container-md border bg-surface-card p-5">
          <p className="text-xs text-text-secondary">Total saved across {plural(active.length, "goal")}</p>
          <p className="mt-1 text-heading-md tabular-nums">
            <RollingCounter value={totalSaved} />
            <span className="text-sm font-normal text-text-secondary"> of {formatCurrency(totalTarget)}</span>
          </p>
          <p className="mt-1 text-sm text-text-secondary tabular-nums"> {overallPercent}% complete · {formatCurrency(remaining)} to go</p>
          {goalSegments.length >= 2 ? <ContextMeter className="mt-4" label="Share saved for each goal" segments={goalSegments} total={totalTarget > 0 ? totalTarget : undefined} /> : null}
        </section> : null}
        {!visible.length ? (
          <Card>
            <CardContent>
            <EmptyState
              icon={<FlagIcon className="size-6 text-text-secondary" aria-hidden="true" />}
              illustration={view === "active" ? <SavingsIllustration /> : undefined}
              title={view === "archived" ? "No closed goals yet" : "No savings goals yet"}
              description={view === "archived" ? "Goals you close, whether complete or stopped, appear here. You can reopen them at any time" : "For example a 3-month emergency fund, tuition or next year’s trip"}
              action={view === "active" ? <Button variant="outline" onClick={() => { setEditing(null); setFormOpen(true); }}>Add your first goal</Button> : undefined}
            />
            </CardContent>
          </Card>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {visible.map(goal => {
              const p = goalProgress(goal, today);
              const runway = /ฉุกเฉิน|สำรอง|emergency/i.test(goal.name)
                ? calculateEmergencyRunway(goal.savedAmount, avgMonthlyExpense)
                : null;
              return (
                <li key={goal.id} className="flex flex-col gap-4 rounded-container-md border bg-surface-card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="break-words text-heading-sm">{goal.name}</h2>
                      <p className="mt-1 text-xs text-text-secondary">{goal.targetDate ? `By ${formatDate(goal.targetDate)}` : "No target date"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {p.done ? <StatusBadge tone="success">Complete</StatusBadge> : p.overdue ? <StatusBadge tone="danger">Past target date</StatusBadge> : null}
                      <ActionMenu label={`Options for ${goal.name}`} items={[
                        { label: "Edit", icon: <EditIcon />, onSelect: () => { setEditing(goal); setFormOpen(true); } },
                        { label: goal.isArchived ? "Reopen" : "Close goal", icon: <BookmarkIcon />, onSelect: () => void api.archive(goal.id, !goal.isArchived).then(() => { notify.success(goal.isArchived ? `“${goal.name}” reopened` : `“${goal.name}” closed`); return load(); }, error => notify.error(error instanceof Error ? error.message : "Could not save")) },
                        { label: "Delete goal", icon: <TrashIcon />, destructive: true, onSelect: () => confirmation.request({ title: `Delete “${goal.name}”?`, description: "This cannot be undone. The amount saved in this goal will be lost (income and expenses are not affected)", confirmLabel: "Delete goal", destructive: true, successMessage: "Goal deleted", action: async () => { await api.remove(goal.id); await load(); } }) },
                      ]} />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-heading-md tabular-nums">{formatCurrency(goal.savedAmount)}</span>
                      <span className="text-sm tabular-nums text-text-secondary">of {formatCurrency(goal.targetAmount)}</span>
                    </div>
                    <UsageMeter label={`${Math.round(p.percent)}% saved for ${goal.name}`} labelHidden value={Math.min(100, Math.max(0, p.percent))} max={100} tone={p.done ? "success" : "brand"} />
                    <p className="text-xs tabular-nums text-text-secondary">
                      {Math.round(p.percent)}% · {p.done ? "Goal reached" : `${formatCurrency(p.remaining)} to go`}
                      {!p.done && p.perMonth !== null ? ` · save ${formatCurrency(p.perMonth)} a month${p.monthsLeft && p.monthsLeft > 1 ? ` (${p.monthsLeft} months)` : ""}` : ""}
                    </p>
                    {runway !== null ? (
                      <p className="text-xs tabular-nums text-text-secondary">
                        Covers about {runway.toFixed(1)} months (at average spending of {formatCurrency(avgMonthlyExpense)}/month)
                      </p>
                    ) : null}
                  </div>
                  {!goal.isArchived ? (
                    <div className="mt-auto flex flex-wrap gap-2">
                      <Button variant="outline" onClick={() => setMoving({ goalId: goal.id, direction: "add" })}><PlusIcon className="size-4" aria-hidden="true" />Add money</Button>
                      <Button variant="outline" disabled={goal.savedAmount <= 0} onClick={() => setMoving({ goalId: goal.id, direction: "withdraw" })}><MinusIcon className="size-4" aria-hidden="true" />Take out money</Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-xs text-text-secondary">The amount saved is a figure you record yourself. It does not come from your bank and is not counted as an expense · Set savings to put aside before spending in <Link href="/settings/finance" className="text-text-link underline">Settings · Finances</Link></p>
      </>}

    <GoalForm open={formOpen} onOpenChange={setFormOpen} goal={editing} onSubmit={save} />
    {moving && movingGoal ? <MoveMoneyDialog goal={movingGoal} direction={moving.direction} onClose={() => setMoving(null)} onSave={amount => moveMoney(movingGoal.id, amount)} /> : null}
    {confirmation.confirmation}
  </>;
}

type MoveDirection = "add" | "withdraw";

function MigrationNotice() {
  return (
    <div role="status" className="space-y-2 rounded-container-md border border-feedback-warning-border/40 bg-feedback-warning-background p-5 text-sm text-feedback-warning-foreground">
      <p className="font-medium">The database has no savings goals table yet</p>
      <p>This section is not ready yet. Ask your administrator to update the database, then refresh this page</p>
    </div>
  );
}

/**
 * Add to or take money out of a goal. Sends only the amount moved: the server knows the current total, this page may not,
 * so the limits are checked there too. The card's "Add money" / "Take out money" button picks the
 * direction, so the dialog has no switch of its own: a withdrawal can't be saved as a deposit by a missed toggle.
 */
function MoveMoneyDialog({ goal, direction, onClose, onSave }: { goal: SavingsGoal; direction: MoveDirection; onClose: () => void; onSave: (amount: number) => Promise<void> }) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || value <= 0 || !hasAtMostTwoDecimals(value)) { setError("Enter an amount above 0 with up to 2 decimal places"); return; }
    lock.current = true; setBusy(true); setError("");
    try { await onSave(direction === "add" ? value : -value); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save. Please try again"); }
    finally { lock.current = false; setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{direction === "add" ? "Add money" : "Take out money"}</DialogTitle>
          <DialogDescription>
            {direction === "add"
              ? `${goal.name} · ${formatCurrency(goal.savedAmount)} saved so far of ${formatCurrency(goal.targetAmount)}`
              : `${goal.name} · ${formatCurrency(goal.savedAmount)} saved so far. You can take out up to this amount`}
          </DialogDescription>
        </DialogHeader>
        <DialogForm
          onSubmit={submit}
          noValidate
          disabled={busy}
          footer={
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
              <Button type="submit">{busy ? "Saving…" : direction === "add" ? "Add money" : "Take out money"}</Button>
            </DialogFooter>
          }
        >
          {error ? <Alert tone="danger" title={error} /> : null}
          <Field label={direction === "add" ? "Amount to add (baht)" : "Amount to take out (baht)"} id="goal-move-amount">
            <AmountInput autoFocus placeholder="0.00" value={amount} onValueChange={({ value }) => setAmount(value)} />
          </Field>
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
