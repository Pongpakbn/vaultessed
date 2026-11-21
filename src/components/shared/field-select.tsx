"use client"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/** Radix selects cannot hold "" as an item value, so the empty choice is stored as this. */
const EMPTY = "__empty__"

export type FieldSelectOption = { value: string; label: string; disabled?: boolean }

type FieldSelectProps = {
  id?: string
  value: string
  onValueChange: (value: string) => void
  options: readonly FieldSelectOption[]
  /** Label of the "nothing chosen" option, which has the value "". Omit when a choice is required. */
  emptyLabel?: string
  /** Shown while the value is "" and there is no emptyLabel option. */
  placeholder?: string
  disabled?: boolean
  required?: boolean
  className?: string
  "aria-label"?: string
}

/**
 * The design system's Select for a plain list of options. Replaces the native
 * <select> so every dropdown in the app looks and behaves the same; "" still
 * means "nothing chosen", as it did for the native elements.
 */
export function FieldSelect({
  id,
  value,
  onValueChange,
  options,
  emptyLabel,
  placeholder,
  disabled,
  required,
  className,
  "aria-label": ariaLabel,
}: FieldSelectProps) {
  const current = value === "" ? (emptyLabel !== undefined ? EMPTY : undefined) : value
  return (
    <Select
      value={current ?? ""}
      onValueChange={(next) => onValueChange(next === EMPTY ? "" : next)}
      disabled={disabled}
      required={required}
    >
      <SelectTrigger id={id} className={className} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {emptyLabel !== undefined ? <SelectItem value={EMPTY}>{emptyLabel}</SelectItem> : null}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
