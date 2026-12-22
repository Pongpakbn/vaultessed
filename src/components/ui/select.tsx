"use client"

import { Children, isValidElement, useSyncExternalStore, type CSSProperties, type ReactElement, type ReactNode } from "react"
import {
  Select as WdsSelect,
  SelectGroup as WdsSelectGroup,
  SelectItem as WdsSelectItem,
  SelectSeparator as WdsSelectSeparator,
} from "@pongpakbn/ui"
import { cn } from "@/lib/utils"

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

/** Text of the SelectItem whose value is `value`, searched through groups. */
function findItemLabel(nodes: ReactNode, value: string): string | undefined {
  let found: string | undefined
  Children.forEach(nodes, (child) => {
    if (found !== undefined || !isValidElement(child)) return
    const props = child.props as { value?: string; children?: ReactNode }
    if (child.type === SelectItem && props.value === value) {
      const text = Children.toArray(props.children).filter((part) => typeof part === "string" || typeof part === "number").join("")
      found = text || undefined
    } else if (props.children) {
      found = findItemLabel(props.children, value)
    }
  })
  return found
}

const noopSubscribe = () => () => {}

/** false on the server and during hydration, true once the component has mounted in the browser. */
function useMounted() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false)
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
  /** Muted label shown inline before the value, e.g. "Category: Food". Matches ActiveFilterChips. */
  prefix?: string
  children?: ReactNode
}

/** Draws the prefix in front of the trigger's value text (a ::before on the value span, fed by a CSS variable). */
const PREFIX_CLASS = "[&>span:first-child]:before:content-[var(--select-prefix)] [&>span:first-child]:before:text-text-secondary"

function Select({ value, defaultValue, onValueChange, disabled, required, name, prefix, children }: SelectProps) {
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
  // Radix shows the chosen item's text only after its item list mounts in the browser, so the
  // server HTML (and the page until hydration) had an empty trigger. Until mounted, render no value
  // and use the chosen item's label as the placeholder, so the trigger already reads correctly.
  const mounted = useMounted()
  const selectedLabel = !mounted && value ? findItemLabel(content, value) : undefined
  const select = (
    <WdsSelect
      value={selectedLabel !== undefined ? "" : value ?? undefined}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(next)}
      disabled={disabled || triggerProps?.disabled}
      required={required}
      name={name}
      id={triggerProps?.id}
      className={prefix ? cn(PREFIX_CLASS, triggerProps?.className) : triggerProps?.className}
      aria-label={triggerProps?.["aria-label"]}
      invalid={invalid}
      placeholder={selectedLabel ?? placeholder}
    >
      {content}
    </WdsSelect>
  )
  if (!prefix) return select
  // display: contents keeps the wrapper out of layout; the variable still inherits to the trigger.
  return <div className="contents" style={{ "--select-prefix": JSON.stringify(`${prefix}: `) } as CSSProperties}>{select}</div>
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
