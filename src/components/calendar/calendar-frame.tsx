import type { ReactNode } from "react";

const THAI_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const BUDDHIST_YEAR_OFFSET = 543;

/** One flip-tile, like the number plates of a desk calendar. */
function Tile({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <span className={`inline-flex h-10 items-center justify-center rounded-container-sm border bg-surface-card text-heading-sm tabular-nums shadow-raised ${wide ? "px-4" : "w-8"}`}>
      {children}
    </span>
  );
}

/**
 * The frame of the calendar: a subtle header holding the month and year as flip tiles, and the days underneath.
 * The cycle is named after the month it closes in. Colours are the app's own tokens, so it follows light and dark.
 */
export function CalendarFrame({ year, month, children }: { year: number; month: number; children: ReactNode }) {
  const buddhistYear = String(year + BUDDHIST_YEAR_OFFSET);
  return (
    <div className="overflow-hidden rounded-container-md border bg-surface-card">
      <div className="border-b bg-background-subtle px-4 py-3">
        <div className="flex flex-wrap items-center gap-2" role="heading" aria-level={2} aria-label={`${THAI_MONTHS[month - 1]} พ.ศ. ${buddhistYear}`}>
          <Tile wide>{THAI_MONTHS[month - 1]}</Tile>
          <span className="flex gap-1">
            {[...buddhistYear].map((digit, index) => <Tile key={index}>{digit}</Tile>)}
          </span>
        </div>
      </div>
      <div className="p-3 sm:p-4">{children}</div>
    </div>
  );
}
