"use client";

import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "@pongpakbn/icons";
import { ArrowDownLeftIcon, ArrowUpRightIcon } from "@/components/shared/app-icons";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SegmentedControl } from "@/components/shared/segmented-control";
import type { CalendarFilter, CalendarSourceFilter, CycleCalendarData } from "@/lib/calendar";
import { formatCurrency } from "@/lib/format";
import { formatCycleRangeLabel } from "@/lib/payday-cycle";

const FILTER_OPTIONS = [["all", "ทั้งหมด"], ["expense", "รายจ่าย"], ["income", "รายรับ"]] as const;
const SOURCE_OPTIONS = [
  { value: "all", label: "ทุกแหล่ง (ธนาคาร + เงินสด)" },
  { value: "statement", label: "เฉพาะ Statement ธนาคาร" },
  { value: "cash", label: "เฉพาะเงินสด" },
] satisfies { value: CalendarSourceFilter; label: string }[];
const BUDDHIST_YEAR_OFFSET = 543;

const THAI_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const monthName = (month: number) => THAI_MONTHS[month - 1];

/** Cycle-level figures above the grid: income, expense and what is left, plus the average spend per day. */
export function CalendarSummary({ data }: { data: CycleCalendarData }) {
  return (
    <section aria-label="สรุปยอดประจำรอบ" className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
      <StatCard
        label="รายรับรอบนี้"
        icon={<ArrowDownLeftIcon aria-hidden="true" />}
        value={<span className="tabular-nums text-feedback-success-foreground">{data.totalIncome > 0 ? "+" : ""}{formatCurrency(data.totalIncome)}</span>}
        hint={`${data.incomeCount} รายการ`}
      />
      <StatCard
        label="รายจ่ายรอบนี้"
        icon={<ArrowUpRightIcon aria-hidden="true" />}
        value={<span className="tabular-nums text-feedback-danger-foreground">{data.totalExpense > 0 ? "-" : ""}{formatCurrency(data.totalExpense)}</span>}
        hint={`${data.expenseCount} รายการ`}
      />
      <StatCard
        label="คงเหลือสุทธิ"
        icon={<CalendarIcon aria-hidden="true" />}
        value={<span className="tabular-nums">{formatCurrency(data.net)}</span>}
        hint={`เฉลี่ยจ่าย ${formatCurrency(data.avgDailyExpense)} / วัน`}
      />
    </section>
  );
}

export function CalendarToolbar({
  year,
  month,
  years,
  filter,
  source,
  data,
  onYearChange,
  onMonthChange,
  onStep,
  onToday,
  onFilterChange,
  onSourceChange,
}: {
  /** The cycle is named after the month it closes in. */
  year: number;
  month: number;
  /** Gregorian years offered in the picker, newest first. */
  years: number[];
  filter: CalendarFilter;
  source: CalendarSourceFilter;
  data: CycleCalendarData;
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
  /** -1 = previous cycle, 1 = next cycle. */
  onStep: (direction: -1 | 1) => void;
  onToday: () => void;
  onFilterChange: (filter: CalendarFilter) => void;
  onSourceChange: (source: CalendarSourceFilter) => void;
}) {
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="รอบก่อนหน้า" onClick={() => onStep(-1)}>
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
        </Button>
        <Select
          value={String(month)}
          onValueChange={value => onMonthChange(Number(value))}
          items={Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: monthName(index + 1) }))}
        >
          <SelectTrigger className="w-40" aria-label="เลือกเดือน"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Array.from({ length: 12 }, (_, index) => <SelectItem key={index} value={String(index + 1)}>{monthName(index + 1)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select
          value={String(year)}
          onValueChange={value => onYearChange(Number(value))}
          items={years.map(value => ({ value: String(value), label: `พ.ศ. ${value + BUDDHIST_YEAR_OFFSET}` }))}
        >
          <SelectTrigger className="w-36" aria-label="เลือกปี"><SelectValue /></SelectTrigger>
          <SelectContent>
            {years.map(value => <SelectItem key={value} value={String(value)}>{`พ.ศ. ${value + BUDDHIST_YEAR_OFFSET}`}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" aria-label="รอบถัดไป" onClick={() => onStep(1)}>
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </Button>
        <Button variant="outline" onClick={onToday}>วันนี้</Button>
        <div className="flex w-full flex-wrap items-center gap-2 lg:ml-auto lg:w-auto">
          <Select value={source} onValueChange={value => onSourceChange(value as CalendarSourceFilter)} items={SOURCE_OPTIONS}>
            <SelectTrigger className="w-full sm:w-64" aria-label="แหล่งข้อมูล"><SelectValue /></SelectTrigger>
            <SelectContent>
              {SOURCE_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <SegmentedControl label="กรองประเภทรายการ" options={FILTER_OPTIONS} value={filter} onChange={onFilterChange} />
        </div>
      </div>
      <p className="text-sm text-text-secondary">รอบ {formatCycleRangeLabel(data.range)}</p>
    </div>
  );
}
