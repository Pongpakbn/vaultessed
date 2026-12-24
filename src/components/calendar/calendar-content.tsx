"use client";

// /calendar page: one payday cycle (25 Nov - 24 Dec for "December" when the payday is the 25th) of income, expenses,
// bills and installment terms as day cards, with the picked day's rows in a drawer.
//
// Bank rows come from imported statements, never typed here; the only rows added on this page are cash ones, started
// from the day's drawer with the date already filled in. Rows come through the same source hooks as /expenses, /incomes and
// /bills (real data or the labelled demo). A row can be opened for its details or deleted; nothing on screen changes
// until the database confirms the delete.

import { Alert } from "@pongpakbn/ui";
import { useEffect, useMemo, useState } from "react";

import { CalendarDayPanel } from "@/components/calendar/calendar-day-panel";
import { CalendarFrame } from "@/components/calendar/calendar-frame";
import { CalendarGrid } from "@/components/calendar/calendar-grid";
import { CalendarFilters, CalendarSummary, CycleNavigation } from "@/components/calendar/calendar-toolbar";
import { PageHeader } from "@/components/layout/page-header";
import { SectionNavigation } from "@/components/layout/section-navigation";
import { useDemoMode } from "@/components/layout/demo-mode";
import { useAuth } from "@/components/providers/auth-provider";
import { ExpenseForm } from "@/components/expenses/expense-form";
import { IncomeForm } from "@/components/incomes/income-form";
import { ListErrorCard, ListLoadingCard, newId } from "@/components/shared/list-page";
import { TransactionDrawer } from "@/components/shared/transaction-drawer";
import { Button } from "@/components/ui/button";
import { useBillsSource } from "@/hooks/use-bills-source";
import { CAN_FALLBACK_TO_MOCK, expensesErrorMessage, useExpensesSource } from "@/hooks/use-expenses-source";
import { incomesErrorMessage, useIncomesSource } from "@/hooks/use-incomes-source";
import { availableCalendarYears, buildCycleCalendar, type CalendarFilter, type CalendarSourceFilter } from "@/lib/calendar";
import { createExpense } from "@/lib/data/expenses";
import { createIncome } from "@/lib/data/incomes";
import { getInstallments } from "@/lib/data/installments";
import { getAccountTransfers } from "@/lib/data/transaction-analysis";
import { cardDueRows } from "@/lib/card-statement";
import { getDemoTransfers, withDemoAccount } from "@/lib/demo-accounts";
import { toBangkokISODate } from "@/lib/finance-calc";
import { unpaidInstallments, type UnpaidInstallment } from "@/lib/installments";
import { MOCK_USER_ID } from "@/lib/mock-data";
import { currentPaydayCycle, formatCycleRangeLabel, getPaydayCycleRange } from "@/lib/payday-cycle";
import { analysisForNewEntry } from "@/lib/transaction-analysis";
import { useEntryAccounts } from "@/hooks/use-accounts";
import { useIncomeDay } from "@/hooks/use-income-day";
import type { AccountTransfer, ExpenseInput, IncomeInput } from "@/types/finance";
import { notify } from "@/lib/notify";

type Detail = { kind: "expense" | "income"; id: string };
type CashForm = { kind: "expense" | "income"; date: string };

const validYear = (year?: number) => (year && year >= 1900 && year <= 2200 ? year : undefined);

/** The day to select when a cycle opens: today if it is inside, else the cycle's first day. */
function defaultDateFor(range: { start: string; end: string }, todayISO: string): string {
  return todayISO >= range.start && todayISO <= range.end ? todayISO : range.start;
}

export function CalendarContent({
  initialYear,
  initialMonth,
  initialDate,
}: {
  initialYear?: number;
  initialMonth?: number;
  initialDate?: string;
}) {
  const [todayISO] = useState(() => toBangkokISODate(new Date()));
  const { mode, status: expensesStatus, expenses, setExpenses, loadError: expensesLoadError, retryLoad: retryExpenses, switchToMock, switchToReal } = useExpensesSource("all");
  const { status: incomesStatus, incomes, setIncomes, loadError: incomesLoadError, retryLoad: retryIncomes } = useIncomesSource();
  const { status: billsStatus, bills, retryLoad: retryBills } = useBillsSource();
  const { authConfigured } = useAuth();
  useDemoMode(mode === "mock", authConfigured ? switchToReal : undefined);

  // Payday and installment terms come from Settings and /bills. Both are extras: if they cannot be read the calendar
  // still draws (as calendar months, without installment marks) instead of failing.
  const { incomeDay, ready: incomeDayReady } = useIncomeDay(mode === "mock");
  const [installmentDues, setInstallmentDues] = useState<UnpaidInstallment[]>([]);
  const [transfers, setTransfers] = useState<AccountTransfer[]>(() => (mode === "mock" ? getDemoTransfers() : []));
  useEffect(() => {
    if (mode === "mock") return;
    let cancelled = false;
    getInstallments().then(state => unpaidInstallments(state), () => []).then(dues => { if (!cancelled) setInstallmentDues(dues); });
    getAccountTransfers().then(rows => { if (!cancelled) setTransfers(rows); }, () => undefined);
    return () => { cancelled = true; };
  }, [mode]);

  // The cycle is named after the month it closes in; with no payday set it is the calendar month.
  const [picked, setPicked] = useState<{ year: number; month: number } | null>(() =>
    initialMonth != null && initialMonth >= 1 && initialMonth <= 12 ? { year: validYear(initialYear) ?? Number(todayISO.slice(0, 4)), month: initialMonth } : null
  );
  const current = currentPaydayCycle(todayISO, incomeDay);
  const { year, month } = picked ?? current;
  const range = useMemo(() => getPaydayCycleRange(year, month, incomeDay), [year, month, incomeDay]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dateChoice, setDateChoice] = useState<string | null>(initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) ? initialDate : null);
  // A picked day outside the open cycle falls back to the cycle's default day (today, or its first day).
  const selectedDate = dateChoice && dateChoice >= range.start && dateChoice <= range.end ? dateChoice : defaultDateFor(range, todayISO);
  const [filter, setFilter] = useState<CalendarFilter>("all");
  const [source, setSource] = useState<CalendarSourceFilter>("all");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [cashForm, setCashForm] = useState<CashForm | null>(null);
  const { accounts: allAccounts } = useEntryAccounts(true);

  const cardDues = useMemo(
    () => cardDueRows(allAccounts, bills, expenses, incomes, mode === "mock" ? getDemoTransfers() : transfers, todayISO),
    [allAccounts, bills, expenses, incomes, mode, transfers, todayISO]
  );
  const data = useMemo(() => buildCycleCalendar(range, expenses, incomes, bills, installmentDues, todayISO, source, cardDues, incomeDay), [range, expenses, incomes, bills, installmentDues, todayISO, source, cardDues, incomeDay]);
  const years = useMemo(() => {
    const known = availableCalendarYears(expenses, incomes, current.year);
    return known.includes(year) ? known : [...known, year].sort((a, b) => b - a);
  }, [expenses, incomes, current.year, year]);

  const selectedDay = data.byDate[selectedDate] ?? null;
  const detailRow = detail ? (detail.kind === "expense" ? expenses.find(row => row.id === detail.id) : incomes.find(row => row.id === detail.id)) : undefined;

  // ---------- Navigation ----------

  function goToCycle(nextYear: number, nextMonth: number) {
    setPicked({ year: nextYear, month: nextMonth });
    setDateChoice(null);
  }

  function stepCycle(direction: -1 | 1) {
    const next = new Date(Date.UTC(year, month - 1 + direction, 1));
    goToCycle(next.getUTCFullYear(), next.getUTCMonth() + 1);
  }

  function selectDate(date: string) {
    setDateChoice(date);
    setDrawerOpen(true);
  }

  // ---------- Cash entries (the only rows typed here; state changes only AFTER a successful request) ----------

  async function saveCashExpense(values: ExpenseInput) {
    if (mode === "mock") {
      setExpenses(prev => [{ ...withDemoAccount(values), id: newId("exp"), userId: MOCK_USER_ID, createdAt: new Date().toISOString() }, ...prev]);
      notify.success("Entry added (demo mode)");
      return;
    }
    try {
      const created = await createExpense(values);
      setExpenses(prev => [{ ...created, analysis: created.analysis ?? analysisForNewEntry(allAccounts.find(a => a.id === values.accountId)) }, ...prev]);
      notify.success("Cash expense added");
    } catch (error) {
      throw new Error(expensesErrorMessage(error)); // the form keeps its values and shows the message
    }
  }

  async function saveCashIncome(values: IncomeInput) {
    if (mode === "mock") {
      setIncomes(prev => [{ ...withDemoAccount(values), source: "web", id: newId("inc"), userId: MOCK_USER_ID, createdAt: new Date().toISOString() }, ...prev]);
      notify.success("Entry added (demo mode)");
      return;
    }
    try {
      const created = await createIncome(values);
      setIncomes(prev => [{ ...created, analysis: created.analysis ?? analysisForNewEntry(allAccounts.find(a => a.id === values.accountId)) }, ...prev]);
      notify.success("Cash income added");
    } catch (error) {
      throw new Error(incomesErrorMessage(error));
    }
  }

  // ---------- Render ----------

  // The cycle depends on the payday, so the grid waits for Settings: otherwise it would draw the calendar month and jump.
  const loading = expensesStatus === "loading" || incomesStatus === "loading" || billsStatus === "loading" || !incomeDayReady;
  const failed = expensesStatus === "error" || incomesStatus === "error";

  return (
    <>
      <PageHeader
        title="Transactions"
        description="See each day’s income, expenses, bills and installments by payday cycle"
        tabs={<SectionNavigation />}
        action={
          <Button variant="outline" onClick={() => setCashForm({ kind: "expense", date: selectedDate })}>Add cash entry</Button>
        }
      />

      {loading ? (
        <ListLoadingCard rows={6} />
      ) : failed ? (
        <ListErrorCard
          title="Could not load the calendar"
          description={expensesLoadError ?? incomesLoadError}
          onRetry={() => { retryExpenses(); retryIncomes(); retryBills(); }}
          onUseMock={CAN_FALLBACK_TO_MOCK ? switchToMock : undefined}
        />
      ) : (
        <>
          {billsStatus === "error" && (
            <Alert
              tone="warning"
              className="mb-4"
              title="Could not load bills due. The calendar still shows income and expenses, but without bill markers"
              action={<Button variant="outline" size="sm" onClick={retryBills}>Try again</Button>}
            />
          )}
          <CalendarFilters filter={filter} source={source} onFilterChange={setFilter} onSourceChange={setSource} />
          <CalendarSummary data={data} />
          <CalendarFrame
            year={year}
            month={month}
            rangeLabel={formatCycleRangeLabel(data.range)}
            navigation={
              <CycleNavigation
                year={year}
                month={month}
                years={years}
                onYearChange={nextYear => goToCycle(nextYear, month)}
                onMonthChange={nextMonth => goToCycle(year, nextMonth)}
                onStep={stepCycle}
                onToday={() => { setPicked(null); setDateChoice(null); }}
              />
            }
          >
            <CalendarGrid cells={data.cells} selectedDate={selectedDate} filter={filter} onSelect={selectDate} />
          </CalendarFrame>
          <CalendarDayPanel
            // Hidden while a dialog or form from the drawer is on top, and back when it closes.
            open={drawerOpen && !detail && !cashForm}
            onOpenChange={setDrawerOpen}
            day={selectedDay}
            incomeDay={incomeDay}
            filter={filter}
            onOpenExpense={row => setDetail({ kind: "expense", id: row.id })}
            onOpenIncome={row => setDetail({ kind: "income", id: row.id })}
            onAddCash={(kind, date) => setCashForm({ kind, date })}
          />
        </>
      )}

      {cashForm?.kind === "expense" && (
        <ExpenseForm key={`cash-expense-${cashForm.date}`} open onOpenChange={next => { if (!next) setCashForm(null); }} expense={null} cashOnly defaultDate={cashForm.date} knownExpenses={expenses} onSubmit={saveCashExpense} />
      )}
      {cashForm?.kind === "income" && (
        <IncomeForm key={`cash-income-${cashForm.date}`} open onOpenChange={next => { if (!next) setCashForm(null); }} income={null} cashOnly defaultDate={cashForm.date} onSubmit={saveCashIncome} />
      )}

      {detail && detailRow && (
        <TransactionDrawer
          key={detail.id}
          row={detailRow}
          demo={mode === "mock"}
          knownExpenses={expenses}
          onClose={() => setDetail(null)}
          onChanged={() => { retryExpenses(); retryIncomes(); }}
        />
      )}
    </>
  );
}
