"use client";


import { RotateCcwIcon, SearchIcon, SlidersHorizontalIcon } from "@pongpakbn/icons";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ActiveFilterChips, type ActiveFilterChip } from "@/components/shared/active-filter-chips";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { INCOME_TYPES } from "@/lib/constants";
import { formatMonthLabel } from "@/lib/format";

/** Search + filter by income type and month. Same layout as ExpenseFilters: search left, filters right. */
export function IncomeFilters({
  search,
  onSearchChange,
  incomeType,
  onTypeChange,
  month,
  onMonthChange,
  monthOptions,
  hasActiveFilters,
  onReset,
  accountFilter,
  chips = [],
}: {
  /** Filters in effect (non-default), shown as removable chips under the search bar. */
  chips?: ActiveFilterChip[];
  /** Account select rendered at the far right of the filter row. */
  accountFilter?: ReactNode;
  search: string;
  onSearchChange: (value: string) => void;
  incomeType: string;
  onTypeChange: (value: string) => void;
  /** "all" or "YYYY-MM-01" */
  month: string;
  onMonthChange: (value: string) => void;
  /** "YYYY-MM-01" values, newest first (recentMonthOptions, the same list as the expense filters). */
  monthOptions: string[];
  hasActiveFilters: boolean;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="flex gap-2 sm:w-72 sm:flex-none">
      {/* min-w-0: without it the input's intrinsic width pushed the filter button off a 390px screen */}
      <div className="relative min-w-0 flex-1">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-secondary" />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="ค้นหาผู้จ่าย รายละเอียด หรือหมายเหตุ…"
          className="pl-8"
          aria-label="ค้นหารายรับ"
        />
      </div>
      {/* Phones: the dropdowns fold behind one button so the list starts on the first screen */}
      <Button
        variant="outline"
        className="relative shrink-0 sm:hidden"
        aria-expanded={open}
        aria-controls="income-filter-fields"
        onClick={() => setOpen((v) => !v)}
      >
        <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
        ตัวกรอง{chips.length > 0 ? ` (${chips.length})` : ""}
        {/* wds-allow: the ring cuts the dot out from the button edge; it is not a focus indicator */}
        {hasActiveFilters ? <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-action-primary-default ring-2 ring-surface-card" aria-label="มีตัวกรองที่ใช้อยู่" /> : null}
      </Button>
      </div>
      <div className="min-w-0 empty:hidden sm:order-last sm:basis-full"><ActiveFilterChips chips={chips} onClearAll={onReset} /></div>

      <div id="income-filter-fields" className={cn("flex-wrap items-center gap-2 sm:ml-auto sm:flex sm:flex-wrap sm:justify-end", open ? "flex" : "hidden")}>
        {/* Month first, as on the expenses page (month · category · status). */}
        <div className="w-full space-y-1 sm:w-auto"><Label htmlFor="income-filter-month" className="text-xs text-text-secondary sm:sr-only">เดือน</Label>
          <Select
            prefix="เดือน"
            value={month}
            onValueChange={(value) => onMonthChange(String(value))}
            items={[
              { value: "all", label: "ทุกเดือน" },
              ...monthOptions.map((m) => ({ value: m, label: formatMonthLabel(m.slice(0, 7)) })),
            ]}
          >
            <SelectTrigger id="income-filter-month" className="w-full sm:w-48 max-sm:[&>span:first-child]:before:hidden" aria-label="กรองตามเดือน">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ทุกเดือน</SelectItem>
              {monthOptions.map((m) => (
                <SelectItem key={m} value={m}>
                  {formatMonthLabel(m.slice(0, 7))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-full space-y-1 sm:w-auto"><Label htmlFor="income-filter-type" className="text-xs text-text-secondary sm:sr-only">ประเภท</Label>
          <Select
            prefix="ประเภท"
            value={incomeType}
            onValueChange={(value) => onTypeChange(String(value))}
            items={[
              { value: "all", label: "ทุกประเภท" },
              ...INCOME_TYPES.map((t) => ({ value: t, label: t })),
            ]}
          >
            <SelectTrigger id="income-filter-type" className="w-full sm:w-52 max-sm:[&>span:first-child]:before:hidden" aria-label="กรองตามประเภทรายรับ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ทุกประเภท</SelectItem>
              {INCOME_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {accountFilter}

        {hasActiveFilters ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={onReset}
            aria-label="ล้างตัวกรอง"
          >
            <RotateCcwIcon className="size-4" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
