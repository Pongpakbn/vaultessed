"use client";

import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { Toaster as Sonner } from "sonner";

/**
 * Unstyled Sonner drawn with our tokens: Sonner's own stylesheet is
 * unlayered, so it would beat every Tailwind utility, and its theme prop
 * would duplicate the `dark` class that the tokens already follow.
 */
function Toaster() {
  return (
    <Sonner
      position="top-right"
      style={{ zIndex: 1000 }}
      containerAriaLabel="การแจ้งเตือน"
      icons={{
        success: <CircleCheck className="size-5 text-success-strong" />,
        info: <Info className="size-5 text-info-strong" />,
        error: <CircleAlert className="size-5 text-danger-strong" />,
        close: <X className="size-4" />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: "ปิดการแจ้งเตือน",
        classNames: {
          toast:
            "flex w-(--width) items-start gap-3 rounded-lg bg-popover p-4 font-sans text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 data-[expanded=false]:data-[front=false]:*:opacity-0",
          icon: "shrink-0",
          content: "min-w-0 flex-1",
          title: "font-medium",
          closeButton:
            "order-last -my-1 -mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:size-11 pointer-coarse:-my-3 pointer-coarse:-mr-3",
        },
      }}
    />
  );
}

export { Toaster };
