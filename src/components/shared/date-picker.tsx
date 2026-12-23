"use client";

import { DatePicker as WdsDatePicker } from "@pongpakbn/ui";

/**
 * Adapter over the design system's DatePicker that keeps the app's contract:
 * an ISO `YYYY-MM-DD` string in and out ("" when empty). The field shows the
 * Buddhist-era year (15/09/2569), accepts typing, and opens a calendar.
 */
export function DatePicker({
  id,
  value,
  onChange,
  className,
  "aria-invalid": ariaInvalid,
}: {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  className?: string;
  "aria-invalid"?: boolean;
}) {
  return (
    <WdsDatePicker
      id={id}
      className={className}
      invalid={ariaInvalid}
      fixedWeeks
      value={value || null}
      onValueChange={(iso) => onChange(iso ?? "")}
    />
  );
}
