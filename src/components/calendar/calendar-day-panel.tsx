"use client";

import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@pongpakbn/ui";
import { SignedAmount } from "@/components/shared/signed-amount";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { ExpenseStatusBadge } from "@/components/expenses/expense-status-badge";
import { Button } from "@/components/ui/button";
import type { CalendarDaySummary, CalendarFilter } from "@/lib/calendar";
import { formatCategory, formatCurrency, formatDate } from "@/lib/format";
import { otherCycleNote } from "@/lib/payday-cycle";
import { expenseCategory, incomeCategory } from "@/lib/transaction-analysis";
import type { Expense, Income } from "@/types/finance";

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0 rounded-container-md border border-border-strong/40 bg-surface-card p-2">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className={`text-xs font-semibold tabular-nums sm:text-sm ${tone ?? "text-text-primary"}`}>{value}</p>
    </div>
  );
}

/** One transaction of the day, a button that opens the detail dialog. */
function EntryRow({ title, category, amount, direction, badge, note, onClick }: {
  title: string;
  category: string;
  amount: number;
  direction: "in" | "out";
  badge?: React.ReactNode;
  note?: string | null;
  onClick: () => void;
}) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-control-md px-2 py-2 text-left transition-colors hover:bg-interactive-hover">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-text-primary">{title}</span>
          <span className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">{category}{badge}</span>
          {note ? <span className="block text-xs text-text-secondary">{note}</span> : null}
        </span>
        <span className="shrink-0 text-sm font-medium tabular-nums"><SignedAmount amount={amount} sign={direction === "in" ? "+" : "-"} colored /></span>
      </button>
    </li>
  );
}

/** The picked day, in a right-hand drawer over the full-width calendar. */
export function CalendarDayPanel({
  open,
  onOpenChange,
  day,
  incomeDay,
  filter,
  onOpenExpense,
  onOpenIncome,
  onAddCash,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  day: CalendarDaySummary | null;
  incomeDay: number | null;
  /** The list follows the calendar filter; the three figures above it always show the whole day. */
  filter: CalendarFilter;
  onOpenExpense: (expense: Expense) => void;
  onOpenIncome: (income: Income) => void;
  /** Opens the cash form for this day. */
  onAddCash: (kind: "expense" | "income", date: string) => void;
}) {
  if (!day) return null;
  const incomes = filter === "expense" ? [] : day.incomes;
  const expenses = filter === "income" ? [] : day.expenses;
  const hasRows = incomes.length + expenses.length > 0;
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent side="right" size="md">
        <DrawerHeader>
          <DrawerTitle>{formatDate(day.date)}{day.isToday ? " (today)" : ""}</DrawerTitle>
          <DrawerDescription>Income, expenses and bills due on this day</DrawerDescription>
        </DrawerHeader>
        <DrawerBody className="space-y-4 overflow-x-hidden">
        <div className="grid grid-cols-3 gap-2">
          <Figure label="Income" value={formatCurrency(day.income)} tone="text-feedback-success-foreground" />
          <Figure label="Expenses" value={formatCurrency(day.expense)} tone="text-feedback-danger-foreground" />
          <Figure label="Net" value={formatCurrency(day.net)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => onAddCash("expense", day.date)}>+ Cash out</Button>
          <Button variant="outline" size="sm" onClick={() => onAddCash("income", day.date)}>+ Cash in</Button>
        </div>

        {day.billDues.length + day.installmentDues.length > 0 && (
          <section aria-label="Due" className="rounded-container-md border border-feedback-warning-border bg-feedback-warning-background p-3">
            <p className="mb-1 text-sm font-medium text-feedback-warning-foreground">Due</p>
            <ul className="space-y-1">
              {day.billDues.map(({ bill, amount }) => (
                <li key={bill.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-text-primary">{bill.name}</span>
                  <span className="shrink-0 tabular-nums text-text-primary">{formatCurrency(amount)}</span>
                </li>
              ))}
              {day.installmentDues.map(({ term, amount }) => (
                <li key={`${term.planId}:${term.dueDate}`} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-text-primary">{term.name} (installment)</span>
                  <span className="shrink-0 tabular-nums text-text-primary">{formatCurrency(amount)}</span>
                </li>
              ))}
            </ul>
            <Link href="/bills" className="mt-2 inline-block text-sm font-medium text-text-link underline-offset-2 hover:underline">Go to bills</Link>
          </section>
        )}

        {hasRows ? (
          <ul className="divide-y divide-border-strong/30" aria-label="Entries for this day">
            {incomes.map(income => (
              <EntryRow key={income.id} title={income.source === "web" ? formatCategory(incomeCategory(income)) : income.source} category={formatCategory(incomeCategory(income))} amount={income.amount} direction="in" note={otherCycleNote(income, incomeDay)} onClick={() => onOpenIncome(income)} />
            ))}
            {expenses.map(expense => (
              <EntryRow
                key={expense.id}
                title={expense.merchantName ?? formatCategory(expenseCategory(expense))}
                category={formatCategory(expenseCategory(expense))}
                amount={expense.amount}
                direction="out"
                badge={expense.status === "pending" ? <ExpenseStatusBadge status="pending" /> : undefined}
                onClick={() => onOpenExpense(expense)}
              />
            ))}
          </ul>
        ) : (
          <EmptyState size="sm" variant="cleared" title="Nothing on this day" description="Entries appear once you import a statement that covers this day" />
        )}

        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}
