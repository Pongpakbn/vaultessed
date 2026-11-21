"use client";


import { RotateCcwIcon, SearchIcon } from "@pongpakbn/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
}: {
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
  const allMonths = status === "pending";
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-secondary" />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="ค้นหาชื่อร้านหรือผู้รับเงิน…"
          className="pl-8"
          aria-label="ค้นหาชื่อร้านหรือผู้รับเงิน"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={allMonths ? "all" : month}
          onValueChange={(value) => onMonthChange(String(value))}
          disabled={allMonths}
          items={[
            { value: "all", label: "ทุกเดือน" },
            ...monthOptions.map((m) => ({ value: m, label: m === "all" ? "ทุกเดือน" : formatMonthLabel(m.slice(0, 7)) })),
          ]}
        >
          <SelectTrigger className="w-full sm:w-36" aria-label="เลือกเดือน">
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

        <Select
          value={category}
          onValueChange={(value) => onCategoryChange(String(value))}
          items={[{ value: "all", label: "ทุกหมวดหมู่" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
        >
          <SelectTrigger className="w-full sm:w-40" aria-label="กรองตามหมวดหมู่">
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

        <Select
          value={status}
          onValueChange={(value) => onStatusChange(value as ExpenseStatus | "all")}
          items={[
            { value: "all", label: "ทุกสถานะ" },
            ...STATUS_OPTIONS.map((s) => ({ value: s, label: getStatusLabel(s) })),
          ]}
        >
          <SelectTrigger className="w-full sm:w-36" aria-label="กรองตามสถานะ">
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

        {hasActiveFilters ? (
          <Button variant="ghost" size="icon" onClick={onReset} aria-label="ล้างตัวกรอง">
            <RotateCcwIcon className="size-4" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
