"use client";

import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "@pongpakbn/icons";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import type { CalendarFilter, CalendarSourceFilter, CycleCalendarData } from "@/lib/calendar";
import { formatCurrency, formatDate, MONTHS } from "@/lib/format";
import { cn } from "@/lib/utils";
import { plural } from "@/lib/plural";

const FILTER_OPTIONS = [["all", "All"], ["expense", "Expenses"], ["income", "Income"]] as const;
const SOURCE_OPTIONS = [
  { value: "all", label: "All sources (bank + cash)" },
  { value: "statement", label: "Bank statements only" },
  { value: "cash", label: "Cash only" },
] satisfies { value: CalendarSourceFilter; label: string }[];
/** Short form ("Dec"): the full name does not fit between the two arrows on a phone. */
const monthName = (month: number) => MONTHS[month - 1].slice(0, 3);

/** Cycle-level figures above the grid: income, expense and what is left, plus the average spend per day. */
export function CalendarSummary({ data }: { data: CycleCalendarData }) {
  const figures = [
    {
      label: "Income this cycle",
      shortLabel: "Income",
      icon: <ArrowDownLeftIcon aria-hidden="true" />,
      value: `${data.totalIncome > 0 ? "+" : ""}${formatCurrency(data.totalIncome)}`,
      tone: "text-feedback-success-foreground",
      hint: plural(data.incomeCount, "entry", "entries"),
    },
    {
      label: "Expenses this cycle",
      shortLabel: "Expenses",
      icon: <ArrowUpRightIcon aria-hidden="true" />,
      value: `${data.totalExpense > 0 ? "-" : ""}${formatCurrency(data.totalExpense)}`,
      tone: "text-feedback-danger-foreground",
      hint: plural(data.expenseCount, "entry", "entries"),
    },
    {
      label: "Net left",
      shortLabel: "Net left",
      icon: <CalendarIcon aria-hidden="true" />,
      value: formatCurrency(data.net),
      tone: "text-text-primary",
      hint: `${formatCurrency(data.avgDailyExpense)} spent per day on average`,
    },
  ];
  return (
    <section aria-label="Cycle summary" className="mb-4">
      {/* Phones: one strip, so the grid is not pushed a screen down by three stacked cards. */}
      <dl className="grid grid-cols-3 gap-2 rounded-container-md border bg-surface-card p-3 sm:hidden">
        {figures.map(figure => (
          <div key={figure.label} className="min-w-0">
            <dt className="text-xs text-text-secondary">{figure.shortLabel}</dt>
            <dd className={cn("text-sm font-semibold tabular-nums wrap-anywhere", figure.tone)}>{figure.value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid grid-cols-3 gap-4 max-sm:hidden">
        {figures.map(figure => (
          <StatCard key={figure.label} label={figure.label} icon={figure.icon} value={<span className={cn("tabular-nums", figure.tone)}>{figure.value}</span>} hint={figure.hint} />
        ))}
      </div>
      {/* The total and the grid differ for a salary paid early, so say where it went. */}
      {data.salaryForNextCycle.map(income => (
        <p key={income.id} className="mt-2 text-sm text-text-secondary">Salary of {formatCurrency(income.amount)} paid early on {formatDate(income.incomeDate)} counts in the next cycle</p>
      ))}
      {data.salaryPaidBeforeCycle.map(income => (
        <p key={income.id} className="mt-2 text-sm text-text-secondary">Includes salary of {formatCurrency(income.amount)} paid early on {formatDate(income.incomeDate)}</p>
      ))}
    </section>
  );
}

/** What the grid shows: which source the rows come from and which kind. */
export function CalendarFilters({
  filter,
  source,
  onFilterChange,
  onSourceChange,
}: {
  filter: CalendarFilter;
  source: CalendarSourceFilter;
  onFilterChange: (filter: CalendarFilter) => void;
  onSourceChange: (source: CalendarSourceFilter) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Select value={source} onValueChange={value => onSourceChange(value as CalendarSourceFilter)} items={SOURCE_OPTIONS}>
        <SelectTrigger className="w-full sm:w-64" aria-label="Source"><SelectValue /></SelectTrigger>
        <SelectContent>
          {SOURCE_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <SegmentedControl label="Filter by type" options={FILTER_OPTIONS} value={filter} onChange={onFilterChange} />
    </div>
  );
}

export function CycleNavigation({
  year,
  month,
  years,
  onYearChange,
  onMonthChange,
  onStep,
  onToday,
}: {
  /** The cycle is named after the month it closes in. */
  year: number;
  month: number;
  /** Gregorian years offered in the picker, newest first. */
  years: number[];
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
  /** -1 = previous cycle, 1 = next cycle. */
  onStep: (direction: -1 | 1) => void;
  onToday: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full">
      {/* Arrows, month and year stay on one line at any width, so "previous" and "next" sit either side of what they change. */}
      <div className="flex min-w-0 items-center gap-2 max-sm:w-full">
        <Button variant="outline" size="icon" aria-label="Previous cycle" onClick={() => onStep(-1)}>
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
        </Button>
        <Select
          value={String(month)}
          onValueChange={value => onMonthChange(Number(value))}
          items={Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: monthName(index + 1) }))}
        >
          <SelectTrigger className="w-28 max-sm:w-auto max-sm:min-w-0 max-sm:flex-1" aria-label="Choose month"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Array.from({ length: 12 }, (_, index) => <SelectItem key={index} value={String(index + 1)}>{monthName(index + 1)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select
          value={String(year)}
          onValueChange={value => onYearChange(Number(value))}
          items={years.map(value => ({ value: String(value), label: String(value) }))}
        >
          <SelectTrigger className="w-28" aria-label="Choose year"><SelectValue /></SelectTrigger>
          <SelectContent>
            {years.map(value => <SelectItem key={value} value={String(value)}>{value}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" aria-label="Next cycle" onClick={() => onStep(1)}>
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <Button variant="outline" onClick={onToday}>Today</Button>
    </div>
  );
}
