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
  className,
  children,
  ...props
}: ComponentProps<typeof ModalContent> & {
  showCloseButton?: boolean
  initialFocus?: FocusTarget
  finalFocus?: FocusTarget
}) {
  // Two layers on purpose: the outer one clips to the rounded corners, the inner one scrolls. With one layer the
  // scrollbar ran into the rounded corner, and the close button (rendered by ModalContent beside the children, so it
  // stays outside the scroll area) must not scroll away with the body. The inner layer repeats the content's own
  // flex gap, since wrapping the children would otherwise collapse the space between header, body and footer. The
  // -m-1.5 / p-1.5 pair gives focus rings room: the scroll box clips at its edge, so without it an input's ring was
  // cut off and ran into the scrollbar.
  return (
    <ModalContent
      // overflow-hidden is last so a caller's own overflow-y-auto cannot replace it and make the outer layer scroll.
      className={cn("max-h-dialog", className, "flex flex-col overflow-hidden")}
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
    >
      <div className="-m-1.5 flex min-h-0 flex-1 flex-col gap-(--wds-dialog-gap) overflow-y-auto overscroll-contain p-1.5">{children}</div>
    </ModalContent>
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
