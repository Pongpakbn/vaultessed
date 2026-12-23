"use client"

import { cloneElement, isValidElement, type ReactElement } from "react"
import {
  Button as WdsButton,
  buttonVariants as wdsButtonVariants,
  type ButtonProps as WdsButtonProps,
} from "@pongpakbn/ui"
import { cn } from "@/lib/utils"

// Thin adapter: call sites keep their variant/size names, the button itself is
// @pongpakbn/ui's. default -> primary, outline -> secondary, destructive -> danger.
type Variant = "default" | "outline" | "secondary" | "ghost" | "destructive" | "link"
type Size = "default" | "xs" | "sm" | "lg" | "icon" | "icon-xs" | "icon-sm" | "icon-lg"

const VARIANT = {
  default: "primary",
  outline: "secondary",
  secondary: "secondary",
  ghost: "ghost",
  destructive: "danger",
  link: "link",
} as const

// The normal button is the design system's sm: 32px high with 14px text beside a mouse, 40px on touch screens.
// Fields, dropdowns and the sidebar are brought to the same size in globals.css ("Compact controls").
const SIZE = {
  default: "sm",
  xs: "sm",
  sm: "sm",
  lg: "lg",
  icon: "sm",
  "icon-xs": "sm",
  "icon-sm": "sm",
  "icon-lg": "lg",
} as const

const isIcon = (size: Size) => size.startsWith("icon")

/** Class names for a link or other element that should look like a Button. touch-area: its tap area (globals.css); a Button has it by its data-slot. */
function buttonVariants({
  variant = "default",
  size = "default",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return wdsButtonVariants({
    variant: VARIANT[variant],
    size: SIZE[size],
    className: cn("touch-area", isIcon(size) && "aspect-square px-0", className),
  })
}

type ButtonProps = Omit<WdsButtonProps, "variant" | "size" | "asChild"> & {
  variant?: Variant
  size?: Size
  /** Render this element (e.g. a router <Link>) with button styling; the Button's children go inside it. */
  render?: ReactElement<{ children?: React.ReactNode }>
}

function Button({ variant = "default", size = "default", render, className, children, ...props }: ButtonProps) {
  const shared = {
    variant: VARIANT[variant],
    size: SIZE[size],
    className: cn(isIcon(size) && "aspect-square px-0", className),
    ...props,
  }
  if (render && isValidElement(render)) {
    return (
      <WdsButton {...shared} asChild>
        {cloneElement(render, undefined, children)}
      </WdsButton>
    )
  }
  // The design system Button defaults to type="button", but a plain HTML <button> (and the shadcn
  // Button this app was written against) submits its form. Keep that default, or a form button with
  // no explicit type silently stops submitting on click. Pass type="button" for a non-submit button.
  return <WdsButton {...shared} type={props.type ?? "submit"}>{children}</WdsButton>
}

export { Button, buttonVariants }
export type { ButtonProps }
