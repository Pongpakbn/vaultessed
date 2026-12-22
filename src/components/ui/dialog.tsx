"use client"

import { Children, isValidElement, type ComponentProps, type ReactNode } from "react"
import {
  Modal,
  ModalBody,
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
  // The header is taken out of the scrolling body and drawn above it, so the title stays beside the close button
  // (rendered by ModalContent as its own corner element) and only the rest scrolls. It is found by type, so a header
  // wrapped inside another component scrolls with the body instead. The scroll layer sits inside an outer
  // overflow-hidden one that clips to the rounded corners (see .dialog-scroll in globals.css for the scrollbar and
  // focus-ring room). It repeats the content's own flex gap, since wrapping the children would otherwise collapse
  // the space between body parts.
  const parts = Children.toArray(children)
  const header = parts.filter((child) => isValidElement(child) && child.type === DialogHeader)
  // The footer is taken out the same way, so its buttons stay in view while the body scrolls.
  const footer = parts.filter((child) => isValidElement(child) && child.type === DialogFooter)
  const body = parts.filter((child) => !header.includes(child) && !footer.includes(child))
  // A DialogForm brings its own scroll area (so its footer can stay outside it); wrapping it again would nest two.
  const bodyOwnsScroll = body.some((child) => isValidElement(child) && child.type === DialogForm)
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
      {header}
      {bodyOwnsScroll ? body : <DialogScrollArea>{body}</DialogScrollArea>}
      {footer}
    </ModalContent>
  )
}

// The one scrolling layer of a dialog: the design system's ModalBody (scrolls, leaves room for focus rings), plus a
// column layout with the dialog's gap, which ModalBody does not set. See .dialog-scroll in globals.css for the scrollbar.
function DialogScrollArea({ children }: { children: ReactNode }) {
  return <ModalBody className="dialog-scroll flex flex-col gap-(--wds-dialog-gap) overscroll-contain">{children}</ModalBody>
}

/**
 * A form dialog body: the fields scroll, the footer stays put below them. Put it directly inside DialogContent,
 * after the DialogHeader. The footer is passed as a prop (not a child) because it must sit outside the scroll area
 * yet inside the <form>, so the submit button still submits. `disabled` disables every field and button at once
 * (the fieldset wraps both), which is how forms lock themselves while saving.
 */
function DialogForm({
  footer,
  disabled,
  children,
  className,
  ...props
}: Omit<ComponentProps<"form">, "children"> & { footer: ReactNode; disabled?: boolean; children: ReactNode }) {
  return (
    <form className={cn("flex min-h-0 flex-1 flex-col gap-(--wds-dialog-gap)", className)} {...props}>
      {/* display: contents, because a fieldset does not pass its own height down to a flex child inside it (the
          scroll area grew to its full content and pushed the footer out of the dialog). */}
      <fieldset disabled={disabled} className="contents">
        <DialogScrollArea>{children}</DialogScrollArea>
        {footer}
      </fieldset>
    </form>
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
          <Button variant="outline">Close</Button>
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
  DialogForm,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
}
