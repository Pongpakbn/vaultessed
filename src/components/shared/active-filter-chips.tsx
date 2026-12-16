"use client";

import { Tag } from "@pongpakbn/ui";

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
      {chips.map(chip => <Tag key={chip.key} onRemove={chip.onRemove} className="shrink-0">{chip.label}</Tag>)}
      {chips.length > 1 ? <Button variant="ghost" size="sm" className="shrink-0" onClick={onClearAll}>ล้างทั้งหมด</Button> : null}
    </div>
  );
}
