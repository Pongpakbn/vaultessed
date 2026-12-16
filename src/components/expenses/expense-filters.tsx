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
import { CATEGORIES } from "@/lib/constants";
import { formatMonthLabel, getStatusLabel } from "@/lib/format";
import type { ExpenseStatus } from "@/types/finance";

const STATUS_OPTIONS: ExpenseStatus[] = ["pending", "confirmed", "cancelled"];

/** SearchIcon by merchant name + filter by month, category and status.
 *  Pending rows are listed from every month, so the month picker is
 *  disabled while the status filter is "pending". */
export function ExpenseFilters({
  search,
  onSearchChange,
  month,
  onMonthChange,
  monthOptions,
  category,
  onCategoryChange,
  status,
  onStatusChange,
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
  /** "YYYY-MM-01" */
  month: string;
  onMonthChange: (value: string) => void;
  monthOptions: string[];
  category: string;
  onCategoryChange: (value: string) => void;
  status: ExpenseStatus | "all";
  onStatusChange: (value: ExpenseStatus | "all") => void;
  hasActiveFilters: boolean;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const allMonths = status === "pending";
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="flex gap-2 sm:w-72 sm:flex-none">
      {/* min-w-0: without it the input's intrinsic width pushed the filter button off a 390px screen */}
      <div className="relative min-w-0 flex-1">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-secondary" />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="ค้นหาร้าน ผู้รับเงิน หรือหมายเหตุ…"
          className="pl-8"
          aria-label="ค้นหาร้าน ผู้รับเงิน หรือหมายเหตุ"
        />
      </div>
      {/* Phones: the dropdowns fold behind one button so the list starts on the first screen */}
      <Button
        variant="outline"
        className="relative shrink-0 sm:hidden"
        aria-expanded={open}
        aria-controls="expense-filter-fields"
        onClick={() => setOpen((v) => !v)}
      >
        <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
        ตัวกรอง{chips.length > 0 ? ` (${chips.length})` : ""}
        {/* wds-allow: the ring cuts the dot out from the button edge; it is not a focus indicator */}
        {hasActiveFilters ? <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-action-primary-default ring-2 ring-surface-card" aria-label="มีตัวกรองที่ใช้อยู่" /> : null}
      </Button>
      </div>
      <div className="min-w-0 empty:hidden sm:order-last sm:basis-full"><ActiveFilterChips chips={chips} onClearAll={onReset} /></div>

      <div id="expense-filter-fields" className={cn("flex-wrap items-center gap-2 sm:ml-auto sm:flex sm:flex-wrap sm:justify-end", open ? "flex" : "hidden")}>
        <div className="w-full space-y-1 sm:w-auto"><Label htmlFor="expense-filter-month" className="text-xs text-text-secondary sm:sr-only">เดือน</Label>
          <Select
            prefix="เดือน"
            value={allMonths ? "all" : month}
            onValueChange={(value) => onMonthChange(String(value))}
            disabled={allMonths}
            items={[
              { value: "all", label: "ทุกเดือน" },
              ...monthOptions.map((m) => ({ value: m, label: m === "all" ? "ทุกเดือน" : formatMonthLabel(m.slice(0, 7)) })),
            ]}
          >
            <SelectTrigger id="expense-filter-month" className="w-full sm:w-48 max-sm:[&>span:first-child]:before:hidden" aria-label="เลือกเดือน">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ทุกเดือน</SelectItem>
              {monthOptions.map((m) => (
                <SelectItem key={m} value={m}>
                  {m === "all" ? "ทุกเดือน" : formatMonthLabel(m.slice(0, 7))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-full space-y-1 sm:w-auto"><Label htmlFor="expense-filter-category" className="text-xs text-text-secondary sm:sr-only">หมวดหมู่</Label>
          <Select
            prefix="หมวด"
            value={category}
            onValueChange={(value) => onCategoryChange(String(value))}
            items={[{ value: "all", label: "ทุกหมวดหมู่" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
          >
            <SelectTrigger id="expense-filter-category" className="w-full sm:w-52 max-sm:[&>span:first-child]:before:hidden" aria-label="กรองตามหมวดหมู่">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ทุกหมวดหมู่</SelectItem>
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c === "อื่น ๆ" ? "อื่น ๆ (ยังไม่จัดหมวด)" : c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-full space-y-1 sm:w-auto"><Label htmlFor="expense-filter-status" className="text-xs text-text-secondary sm:sr-only">สถานะ</Label>
          <Select
            prefix="สถานะ"
            value={status}
            onValueChange={(value) => onStatusChange(value as ExpenseStatus | "all")}
            items={[
              { value: "all", label: "ทุกสถานะ" },
              ...STATUS_OPTIONS.map((s) => ({ value: s, label: getStatusLabel(s) })),
            ]}
          >
            <SelectTrigger id="expense-filter-status" className="w-full sm:w-48 max-sm:[&>span:first-child]:before:hidden" aria-label="กรองตามสถานะ">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ทุกสถานะ</SelectItem>
              {STATUS_OPTIONS.map((s) => (
                <SelectItem key={s} value={s}>
                  {getStatusLabel(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {accountFilter}

        {hasActiveFilters ? (
          <Button variant="ghost" size="icon" onClick={onReset} aria-label="ล้างตัวกรอง">
            <RotateCcwIcon className="size-4" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
