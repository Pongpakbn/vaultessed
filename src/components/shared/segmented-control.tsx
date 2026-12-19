"use client";

import type { ReactNode } from "react";
import { SegmentedControl as WdsSegmentedControl } from "@pongpakbn/ui";
import { SlidingPill } from "@/components/shared/sliding-pill";

/**
 * Adapter over the design system's SegmentedControl that keeps the app's
 * `[value, label]` option tuples. Pick exactly one of 2-5 short options.
 * An optional third element adds the segment's icon and/or count (shown after the label by the design system; `title` adds a hover tooltip,
 * instead of writing "(2)" into the label).
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  fullWidth,
  scrollable,
  className,
}: {
  /** Accessible name for the group. */
  label: string;
  options: readonly (readonly [T, string] | readonly [T, string, { icon?: ReactNode; count?: number; title?: string }])[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Stretch the track and split it evenly between the options. */
  fullWidth?: boolean;
  /** Scroll sideways instead of overflowing when the options do not fit (narrow screens). */
  scrollable?: boolean;
  className?: string;
}) {
  return (
    <SlidingPill fullWidth={fullWidth} className={className}>
      <WdsSegmentedControl<T>
        aria-label={label}
        options={options.map(([optionValue, text, extra]) => ({ value: optionValue, label: extra?.title ? <span title={extra.title}>{text}</span> : text, icon: extra?.icon, count: extra?.count }))}
        value={value}
        onValueChange={onChange}
        // subtle: the selected segment is a raised pill with a border-strong edge (3:1), which slides between options.
        variant="subtle"
        // sm (32px segments, 40px track): the md track was 48px, taller than the buttons and inputs it sits beside.
        size="sm"
        disabled={disabled}
        fullWidth={fullWidth}
        scrollable={scrollable}
      />
    </SlidingPill>
  );
}
