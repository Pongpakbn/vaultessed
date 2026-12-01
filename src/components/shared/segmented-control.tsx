"use client";

import type { ReactNode } from "react";
import { SegmentedControl as WdsSegmentedControl } from "@pongpakbn/ui";

/**
 * Adapter over the design system's SegmentedControl that keeps the app's
 * `[value, label]` option tuples. Pick exactly one of 2-5 short options.
 * An optional third element adds the segment's icon and/or count (shown after the label by the design system,
 * instead of writing "(2)" into the label).
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: {
  /** Accessible name for the group. */
  label: string;
  options: readonly (readonly [T, string] | readonly [T, string, { icon?: ReactNode; count?: number }])[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <WdsSegmentedControl<T>
      aria-label={label}
      options={options.map(([optionValue, text, extra]) => ({ value: optionValue, label: text, icon: extra?.icon, count: extra?.count }))}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      className={className}
    />
  );
}
