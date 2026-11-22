"use client";

import { SegmentedControl as WdsSegmentedControl } from "@pongpakbn/ui";

/**
 * Adapter over the design system's SegmentedControl that keeps the app's
 * `[value, label]` option tuples. Pick exactly one of 2-5 short options.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  /** Accessible name for the group. */
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <WdsSegmentedControl<T>
      aria-label={label}
      options={options.map(([optionValue, text]) => ({ value: optionValue, label: text }))}
      value={value}
      onValueChange={onChange}
      className={className}
    />
  );
}
