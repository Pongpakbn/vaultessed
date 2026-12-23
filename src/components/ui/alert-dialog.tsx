"use client"

import type { ComponentProps } from "react"
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader as AlertDialogHeader,
  ModalTitle as AlertDialogTitle,
  ModalTrigger,
} from "@pongpakbn/ui"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// Adapter over @pongpakbn/ui's Modal in its confirmation form: not dismissible
// by Esc or an outside click, announced as an alertdialog.
const AlertDialog = Modal
const AlertDialogTrigger = ModalTrigger

function AlertDialogContent({
  // Accepted for compatibility; the confirmation form has one size.
  size,
  ...props
}: ComponentProps<typeof ModalContent> & { size?: "default" | "sm" }) {
  void size
  // md, not the design system's sm: at 25rem with small text a confirmation was easy to misread.
  return <ModalContent size="md" dismissible={false} hideCloseButton {...props} />
}

/** The question being confirmed, at body size so what will happen is easy to read. */
function AlertDialogDescription({ className, ...props }: ComponentProps<typeof ModalDescription>) {
  return <ModalDescription className={cn("text-body-md", className)} {...props} />
}

/** Phones: confirm on top, cancel below. From sm: right-aligned [cancel, confirm]; sm:mr-auto pushes one auxiliary action left. */
function AlertDialogFooter({ className, ...props }: ComponentProps<typeof ModalFooter>) {
  return <ModalFooter className={cn("flex-col-reverse items-stretch sm:flex-row sm:items-center", className)} {...props} />
}

function AlertDialogMedia({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn(
        "mb-2 inline-flex size-10 items-center justify-center rounded-control-md border border-transparent bg-background-subtle dark:border-disabled-border dark:bg-surface-card *:[svg:not([class*='size-'])]:size-6",
        className
      )}
      {...props}
    />
  )
}

function AlertDialogAction(props: ComponentProps<typeof Button>) {
  return (
    <ModalClose asChild>
      <Button {...props} />
    </ModalClose>
  )
}

function AlertDialogCancel({ variant = "ghost", ...props }: ComponentProps<typeof Button>) {
  return (
    <ModalClose asChild>
      <Button variant={variant} {...props} />
    </ModalClose>
  )
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
}
