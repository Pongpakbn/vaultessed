"use client";

import { cn } from "@/lib/utils";

/** Pill-style filter: one option pressed at a time. */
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
    <div role="group" aria-label={label} className={cn("inline-flex max-w-full flex-wrap gap-1 rounded-container-sm bg-background-subtle p-1", className)}>
      {options.map(([option, text]) => {
        const active = option === value;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={cn(
              "min-h-9 rounded-control-md px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-focus-ring",
              active ? "bg-surface-card font-medium text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"
            )}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
