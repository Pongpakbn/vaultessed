"use client"

import type { ComponentProps } from "react"
import {
  Modal,
  ModalClose,
  ModalContent,
  ModalDescription as AlertDialogDescription,
  ModalFooter as AlertDialogFooter,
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
  return <ModalContent size="sm" dismissible={false} hideCloseButton {...props} />
}

function AlertDialogMedia({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn(
        "mb-2 inline-flex size-10 items-center justify-center rounded-control-md bg-background-subtle *:[svg:not([class*='size-'])]:size-6",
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

function AlertDialogCancel({ variant = "outline", ...props }: ComponentProps<typeof Button>) {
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
