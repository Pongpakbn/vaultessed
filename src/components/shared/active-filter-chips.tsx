"use client";

import { XIcon } from "@pongpakbn/icons";

import { Button } from "@/components/ui/button";

export type ActiveFilterChip = {
  key: string;
  /** Short text such as "หมวด: อาหาร". */
  label: string;
  onRemove: () => void;
};

/**
 * The filters in effect as removable chips, so they stay visible when the phone filter drawer is folded.
 * One row that scrolls sideways on phones and wraps from sm up; "ล้างทั้งหมด" appears from two filters.
 */
export function ActiveFilterChips({ chips, onClearAll }: { chips: ActiveFilterChip[]; onClearAll: () => void }) {
  if (chips.length === 0) return null;
  return (
    <div role="group" aria-label="ตัวกรองที่ใช้อยู่" className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
      {chips.map(chip => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onRemove}
          aria-label={`ลบตัวกรอง ${chip.label}`}
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border bg-background-subtle px-3 text-xs text-text-primary transition-colors hover:bg-interactive-hover"
        >
          <span className="whitespace-nowrap">{chip.label}</span>
          <XIcon className="size-3.5 shrink-0 text-text-secondary" aria-hidden="true" />
        </button>
      ))}
      {chips.length > 1 ? <Button variant="ghost" size="sm" className="shrink-0" onClick={onClearAll}>ล้างทั้งหมด</Button> : null}
    </div>
  );
}
