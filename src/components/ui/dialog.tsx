"use client"

import type { ComponentProps, ReactNode } from "react"
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalDescription as DialogDescription,
  ModalFooter as WdsDialogFooter,
  ModalHeader as DialogHeader,
  ModalTitle as DialogTitle,
  ModalTrigger,
} from "@pongpakbn/ui"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// Adapter over @pongpakbn/ui's Modal: same names and props the app already
// uses (Dialog, DialogContent with showCloseButton, DialogFooter...).
const Dialog = Modal
const DialogTrigger = ModalTrigger
const DialogClose = ModalClose

type FocusTarget = () => HTMLElement | boolean | null | undefined

/**
 * initialFocus / finalFocus are the old (base-ui) way to pick where focus goes
 * when a dialog opens and closes: a function returning the element, or
 * true/false for the default/none. Radix does it through the auto-focus events.
 */
function DialogContent({
  showCloseButton = true,
  initialFocus,
  finalFocus,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: ComponentProps<typeof ModalContent> & {
  showCloseButton?: boolean
  initialFocus?: FocusTarget
  finalFocus?: FocusTarget
}) {
  return (
    <ModalContent
      hideCloseButton={!showCloseButton}
      onOpenAutoFocus={(event) => {
        onOpenAutoFocus?.(event)
        const target = initialFocus?.()
        if (target instanceof HTMLElement) {
          event.preventDefault()
          target.focus()
        }
      }}
      onCloseAutoFocus={(event) => {
        onCloseAutoFocus?.(event)
        const target = finalFocus?.()
        if (target === false) event.preventDefault()
        else if (target instanceof HTMLElement) {
          event.preventDefault()
          target.focus()
        }
      }}
      {...props}
    />
  )
}

function DialogFooter({
  showCloseButton = false,
  children,
  className,
  ...props
}: ComponentProps<typeof WdsDialogFooter> & { showCloseButton?: boolean; children?: ReactNode }) {
  // Phones: confirm on top, cancel below (flex-col-reverse). From sm: one right-aligned row [cancel, confirm];
  // put sm:mr-auto on a single auxiliary action to push it to the left.
  return (
    <WdsDialogFooter className={cn("flex-col-reverse items-stretch sm:flex-row sm:items-center", className)} {...props}>
      {children}
      {showCloseButton && (
        <ModalClose asChild>
          <Button variant="outline">ปิด</Button>
        </ModalClose>
      )}
    </WdsDialogFooter>
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
}
