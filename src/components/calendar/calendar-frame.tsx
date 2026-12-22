import type { ReactNode } from "react";
import { MONTHS } from "@/lib/format";

/**
 * The frame of the calendar: a header with the controls that move between cycles, and the days underneath.
 * The cycle is named after the month it closes in, so the dates it covers are spelled out beside the controls.
 */
export function CalendarFrame({ year, month, rangeLabel, navigation, children }: {
  year: number;
  month: number;
  rangeLabel: string;
  navigation: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-container-md border bg-surface-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background-subtle p-3 sm:px-4">
        <h2 className="sr-only">{MONTHS[month - 1]} {year}</h2>
        {navigation}
        <p className="text-sm text-text-secondary">Cycle {rangeLabel}</p>
      </div>
      <div className="p-3 sm:p-4">{children}</div>
    </div>
  );
}
