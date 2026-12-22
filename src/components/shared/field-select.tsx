"use client"

import { useLayoutEffect, useRef, useState } from "react"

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
  /** Muted inline label before the value, e.g. "Account". */
  prefix?: string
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
  prefix,
  "aria-label": ariaLabel,
}: FieldSelectProps) {
  const current = value === "" ? (emptyLabel !== undefined ? EMPTY : undefined) : value

  // A native <select> greys out inside <fieldset disabled>, but the design-system Select does not
  // read the fieldset, so it looked usable while locked. Check the nearest disabled fieldset after
  // each render (its `disabled` is state of an ancestor) and pass it on as the Select's own `disabled`.
  const marker = useRef<HTMLSpanElement>(null)
  const [lockedByFieldset, setLockedByFieldset] = useState(false)
  // No dependency list on purpose, and the update is a no-op unless the value changed, so it cannot loop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const locked = !!marker.current?.parentElement?.closest("fieldset:disabled")
    setLockedByFieldset((previous) => (previous === locked ? previous : locked))
  })

  return (
    <>
    <span ref={marker} hidden aria-hidden="true" />
    <Select
      value={current ?? ""}
      onValueChange={(next) => onValueChange(next === EMPTY ? "" : next)}
      disabled={disabled || lockedByFieldset}
      required={required}
      prefix={prefix}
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
    </>
  )
}
