"use client";

import { CalendarClockIcon } from "@pongpakbn/icons";
import { formatCompactBaht, type CalendarDaySummary, type CalendarFilter } from "@/lib/calendar";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

/** What a screen reader hears for a day: the date, today, the figures the filter shows, and what falls due. */
function dayLabel(day: CalendarDaySummary, filter: CalendarFilter): string {
  const parts = [formatDate(day.date)];
  if (day.isToday) parts.push("วันนี้");
  if (filter !== "income" && day.expense > 0) parts.push(`รายจ่าย ${formatCurrency(day.expense)}`);
  if (filter !== "expense" && day.income > 0) parts.push(`รายรับ ${formatCurrency(day.income)}`);
  if (day.billDues.length > 0) parts.push(`บิลครบกำหนด ${day.billDues.length} รายการ`);
  if (day.installmentDues.length > 0) parts.push(`งวดผ่อนครบกำหนด ${day.installmentDues.length} งวด`);
  if (parts.length === 1 || (parts.length === 2 && day.isToday)) parts.push("ไม่มีรายการ");
  return parts.join(" ");
}

function DayCell({ day, selected, filter, onSelect }: { day: CalendarDaySummary; selected: boolean; filter: CalendarFilter; onSelect: (date: string) => void }) {
  // Days outside the cycle fill the first and last week as faded outlines, so every row is a full week
  // whichever weekday the cycle starts on. They carry no figures and cannot be picked.
  if (!day.inMonth) {
    return (
      <div aria-hidden="true" className="flex min-h-16 flex-col rounded-container-sm border border-dashed border-border-subtle p-0.5 sm:min-h-28 sm:rounded-container-md sm:p-3">
        <span className="text-sm tabular-nums text-text-secondary">{day.day}</span>
      </div>
    );
  }
  const showExpense = filter !== "income" && day.expense > 0;
  const dueCount = day.billDues.length + day.installmentDues.length;
  const hasFigures = day.income > 0 || day.expense > 0 || dueCount > 0;
  const showIncome = filter !== "expense" && day.income > 0;
  const tone = showIncome && (!showExpense || day.income >= day.expense) ? "income" : showExpense ? "expense" : "none";
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={dayLabel(day, filter)}
      onClick={() => onSelect(day.date)}
      className={cn(
        // Each day is its own card (rounded, bordered, gap around it), not a cell of a ruled table.
        "flex min-h-16 min-w-0 flex-col items-stretch gap-0.5 rounded-container-sm border border-border-subtle bg-surface-card p-0.5 text-left transition-colors hover:border-border-strong wds-focus-ring sm:min-h-28 sm:gap-1 sm:rounded-container-md sm:p-3",
        tone === "none" && dueCount === 0 && !selected && "hover:bg-interactive-hover",
        !hasFigures && !selected && !day.isToday && "bg-transparent",
        // Colour follows what the card shows: income-led days green, spend-led days red. The signed amounts carry the same
        // meaning in text, so colour is never the only signal. Dark mode softens the fill so mixed income/expense figures stay crisp.
        tone === "income" && "border-feedback-success-border bg-feedback-success-background dark:bg-feedback-success-background/60",
        tone === "expense" && "border-feedback-danger-border bg-feedback-danger-background dark:bg-feedback-danger-background/60",
        dueCount > 0 && tone === "none" && "border-feedback-warning-border bg-feedback-warning-background dark:bg-feedback-warning-background/60",
        selected && "border-border-strong bg-interactive-selected"
      )}
    >
      <span className="flex items-center justify-between gap-1">
        <span
          className={cn(
            "inline-flex size-6 items-center justify-center rounded-full text-sm tabular-nums",
            day.isToday ? "bg-action-primary-default font-semibold text-action-primary-foreground" : selected ? "font-semibold text-text-primary" : "text-text-primary"
          )}
        >
          {day.day}
        </span>
        {dueCount > 0 && <CalendarClockIcon className="size-4 shrink-0 text-feedback-warning-foreground" aria-hidden="true" />}
      </span>
      {showIncome && <span className="truncate text-xs font-medium tabular-nums sm:text-sm text-feedback-success-foreground">+{formatCompactBaht(day.income)}</span>}
      {showExpense && <span className="truncate text-xs font-medium tabular-nums sm:text-sm text-feedback-danger-foreground">-{formatCompactBaht(day.expense)}</span>}
    </button>
  );
}

/** Net of the week's in-cycle days, by what the filter shows, in satang so the sum is exact. */
function weekNetBaht(week: CalendarDaySummary[], filter: CalendarFilter): number {
  let satang = 0;
  for (const day of week) {
    if (filter !== "expense") satang += Math.round(day.income * 100);
    if (filter !== "income") satang -= Math.round(day.expense * 100);
  }
  return satang / 100;
}

/** Left-hand tile of a row: which week of the cycle it is and what it came to. */
function WeekTile({ number, week, filter }: { number: number; week: CalendarDaySummary[]; filter: CalendarFilter }) {
  const inCycle = week.filter(day => day.inMonth);
  const net = weekNetBaht(inCycle, filter);
  const first = inCycle[0]?.day;
  const last = inCycle[inCycle.length - 1]?.day;
  return (
    <div
      role="group"
      aria-label={`สัปดาห์ที่ ${number} วันที่ ${first} ถึง ${last} สุทธิ ${formatCurrency(net)}`}
      className="flex w-9 shrink-0 flex-col items-center justify-center gap-1 rounded-container-sm border border-border-subtle bg-background-subtle px-0.5 py-2 text-center sm:w-24 sm:rounded-container-md sm:px-2"
    >
      {/* A quarter-turn of a horizontal label inside a tall, narrow box, so the tile keeps its width. */}
      <span className="relative block h-20 w-4">
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90 whitespace-nowrap text-xs font-medium text-text-secondary">สัปดาห์ที่ {number}</span>
      </span>
      {net !== 0 && (
        <span className={cn("text-xs font-medium tabular-nums max-sm:hidden", net > 0 ? "text-feedback-success-foreground" : "text-feedback-danger-foreground")}>
          {net > 0 ? "+" : "-"}{formatCompactBaht(Math.abs(net))}
        </span>
      )}
    </div>
  );
}

export function CalendarGrid({
  cells,
  selectedDate,
  filter,
  onSelect,
}: {
  cells: CalendarDaySummary[];
  selectedDate: string | null;
  filter: CalendarFilter;
  onSelect: (date: string) => void;
}) {
  // cells always hold whole Sunday-to-Saturday weeks, so slicing by 7 gives the rows
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
  return (
    <div>
      <div role="group" aria-label="ปฏิทินรายรับรายจ่ายตามรอบเงินเดือน" className="space-y-1 sm:space-y-2">
        <div className="flex gap-1 sm:gap-2">
          <div className="w-9 shrink-0 sm:w-24" aria-hidden="true" />
          <div className="grid min-w-0 flex-1 grid-cols-7 gap-1 sm:gap-2">
            {WEEKDAYS.map(name => (
              <div key={name} className="py-1 text-center text-xs font-medium text-text-secondary">{name}</div>
            ))}
          </div>
        </div>
        {weeks.map((week, index) => (
          <div key={week[0].date} className="flex gap-1 sm:gap-2">
            <WeekTile number={index + 1} week={week} filter={filter} />
            <div className="grid min-w-0 flex-1 grid-cols-7 gap-1 sm:gap-2">
              {week.map(day => (
                <DayCell key={day.date} day={day} selected={day.date === selectedDate} filter={filter} onSelect={onSelect} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pt-3 text-xs text-text-secondary">
        <span><span className="font-medium text-feedback-success-foreground">+</span> รายรับ</span>
        <span><span className="font-medium text-feedback-danger-foreground">-</span> รายจ่าย</span>
        <span className="inline-flex items-center gap-1"><CalendarClockIcon className="size-4 text-feedback-warning-foreground" aria-hidden="true" />มีบิลหรืองวดผ่อนครบกำหนด</span>
      </div>
    </div>
  );
}
