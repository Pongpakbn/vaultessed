"use client";


import { RotateCcwIcon } from "@pongpakbn/icons";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { INCOME_TYPES } from "@/lib/constants";
import { formatMonthLabel } from "@/lib/format";

export type MonthOption = {
  /** "YYYY-MM" */
  value: string;
  /** Thai display label, e.g. "ก.ย. 2569" */
  label: string;
};

/** Filter by income type and month. */
export function IncomeFilters({
  incomeType,
  onTypeChange,
  month,
  onMonthChange,
  monthOptions,
  hasActiveFilters,
  onReset,
}: {
  incomeType: string;
  onTypeChange: (value: string) => void;
  /** "all" or "YYYY-MM" */
  month: string;
  onMonthChange: (value: string) => void;
  monthOptions: MonthOption[];
  hasActiveFilters: boolean;
  onReset: () => void;
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        <Select
          value={incomeType}
          onValueChange={(value) => onTypeChange(String(value))}
          items={[
            { value: "all", label: "ทุกประเภท" },
            ...INCOME_TYPES.map((t) => ({ value: t, label: t })),
          ]}
        >
          <SelectTrigger className="w-full sm:w-40" aria-label="กรองตามประเภทรายรับ">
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

        <Select
          value={month}
          onValueChange={(value) => onMonthChange(String(value))}
          items={[
            { value: "all", label: "ทุกเดือน" },
            ...monthOptions.map((m) => ({ value: m.value, label: m.label })),
          ]}
        >
          <SelectTrigger className="w-full sm:w-36" aria-label="กรองตามเดือน">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">ทุกเดือน</SelectItem>
            {monthOptions.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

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

/** Builds "YYYY-MM" options (newest first, Thai labels) from a list. */
export function buildMonthOptions(dates: string[]): MonthOption[] {
  const months = new Set(dates.map((iso) => iso.slice(0, 7)));
  return [...months]
    .sort((a, b) => b.localeCompare(a))
    .map((value) => ({ value, label: formatMonthLabel(value) }));
}
