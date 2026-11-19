"use client"

import { Children, isValidElement, type ReactElement, type ReactNode } from "react"
import {
  Select as WdsSelect,
  SelectGroup as WdsSelectGroup,
  SelectItem as WdsSelectItem,
  SelectSeparator as WdsSelectSeparator,
} from "@pongpakbn/ui"

// Adapter over @pongpakbn/ui's Select. Call sites keep the composition they
// already write (Select > SelectTrigger + SelectContent > SelectItem...); the
// trigger's id / className / aria props and the items are handed to the
// design system's single-element Select, which renders both.

type TriggerProps = {
  id?: string
  className?: string
  children?: ReactNode
  disabled?: boolean
  "aria-label"?: string
  "aria-invalid"?: boolean | "true" | "false"
  [key: string]: unknown
}

function SelectTrigger(props: TriggerProps): null {
  void props
  return null
}
function SelectValue(props: { placeholder?: string; className?: string }): null {
  void props
  return null
}
function SelectContent(props: { children?: ReactNode; className?: string; [key: string]: unknown }): null {
  void props
  return null
}
function SelectLabel(props: { children?: ReactNode; className?: string }): null {
  void props
  return null
}
function SelectScrollUpButton(): null {
  return null
}
function SelectScrollDownButton(): null {
  return null
}

function SelectItem({ value, children, className, disabled }: { value: string; children?: ReactNode; className?: string; disabled?: boolean }) {
  return (
    <WdsSelectItem value={value} className={className} disabled={disabled}>
      {children}
    </WdsSelectItem>
  )
}

/** A group's SelectLabel becomes the design system group's label. */
function SelectGroup({ children }: { children?: ReactNode; className?: string }) {
  let label = ""
  const rest: ReactNode[] = []
  Children.forEach(children, (child) => {
    if (isValidElement(child) && child.type === SelectLabel) {
      label = String((child as ReactElement<{ children?: ReactNode }>).props.children ?? "")
    } else {
      rest.push(child)
    }
  })
  return <WdsSelectGroup label={label}>{rest}</WdsSelectGroup>
}

function SelectSeparator() {
  return <WdsSelectSeparator />
}

type SelectProps = {
  value?: string | null
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  required?: boolean
  name?: string
  /** Accepted for compatibility; the items are read from SelectContent. */
  items?: unknown
  children?: ReactNode
}

function Select({ value, defaultValue, onValueChange, disabled, required, name, children }: SelectProps) {
  let trigger: ReactElement<TriggerProps> | undefined
  let content: ReactNode
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    if (child.type === SelectTrigger) trigger = child as ReactElement<TriggerProps>
    else if (child.type === SelectContent) content = (child as ReactElement<{ children?: ReactNode }>).props.children
  })

  const triggerProps = trigger?.props
  let placeholder: string | undefined
  Children.forEach(triggerProps?.children, (child) => {
    if (isValidElement(child) && child.type === SelectValue) {
      placeholder = (child as ReactElement<{ placeholder?: string }>).props.placeholder
    }
  })

  const invalid = triggerProps?.["aria-invalid"] === true || triggerProps?.["aria-invalid"] === "true"
  return (
    <WdsSelect
      value={value ?? undefined}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(next)}
      disabled={disabled || triggerProps?.disabled}
      required={required}
      name={name}
      id={triggerProps?.id}
      className={triggerProps?.className}
      aria-label={triggerProps?.["aria-label"]}
      invalid={invalid}
      placeholder={placeholder}
    >
      {content}
    </WdsSelect>
  )
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
