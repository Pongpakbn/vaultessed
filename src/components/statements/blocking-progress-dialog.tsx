"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";

/**
 * A modal the user cannot dismiss (no close button, Escape and outside clicks do nothing) while a read or a write is
 * running, so nothing else on the page can be touched until it finishes. `value` is 0 to 100, or omitted for "unknown".
 */
export function BlockingProgressDialog({ open, title, message, value, onCancel }: { open: boolean; title: string; message: string; value?: number | null; /** Only for work that is safe to stop (reading a file); a write has none. */ onCancel?: () => void }) {
  return (
    <Dialog open={open} onOpenChange={() => undefined}>
      <DialogContent className="sm:max-w-sm" showCloseButton={false} onEscapeKeyDown={event => event.preventDefault()} onPointerDownOutside={event => event.preventDefault()} onInteractOutside={event => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Do not close or leave this page until it is done</DialogDescription>
        </DialogHeader>
        <div className="space-y-2" role="status" aria-live="polite">
          <p className="text-sm font-medium tabular-nums">{message}</p>
          <Progress value={value ?? null} aria-label={title} />
        </div>
        {onCancel ? <DialogFooter><Button type="button" variant="ghost" onClick={onCancel}>Stop reading</Button></DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
}
