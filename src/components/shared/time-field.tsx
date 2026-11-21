"use client"

import { useEffect, useRef, useState } from "react"

import { Input } from "@/components/ui/input"
import { formatTimeDigits, parseTimeInput } from "@/lib/time-input"

const INVALID_MESSAGE = "กรอกเวลาแบบ 24 ชั่วโมง เช่น 14:30 หรือ 14:30:05"

/**
 * A 24-hour time field that reads and writes "HH:mm" or "HH:mm:ss" (or "" when
 * empty), the way DatePicker reads and writes an ISO date. Typing digits lays
 * them out with colons ("1430" becomes "14:30"). The value only changes once
 * the text is a complete valid time, so callers never see a half-typed time.
 */
export function TimeField({
  id,
  value,
  onChange,
  required,
  className,
  ...aria
}: {
  id?: string
  value: string
  onChange: (time: string) => void
  required?: boolean
  className?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}) {
  // What is being typed, while it is not yet a time; null when the field just shows `value`.
  const [draft, setDraft] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const shown = draft ?? value
  const invalid = draft !== null && draft !== "" && parseTimeInput(draft) === null

  // Keeps native form validation (and the browser's required check) in step with the text.
  useEffect(() => {
    input.current?.setCustomValidity(invalid ? INVALID_MESSAGE : "")
  }, [invalid])

  return (
    <Input
      {...aria}
      ref={input}
      id={id}
      className={className}
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:mm"
      maxLength={8}
      required={required}
      value={shown}
      aria-invalid={invalid || aria["aria-invalid"]}
      onChange={(event) => {
        const text = formatTimeDigits(event.target.value)
        setDraft(text)
        const parsed = parseTimeInput(text)
        if (parsed !== null) onChange(parsed)
        else if (text === "") onChange("")
      }}
      onBlur={() => setDraft(null)}
    />
  )
}
