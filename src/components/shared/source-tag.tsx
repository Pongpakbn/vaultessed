import { CardsIcon, DatabaseIcon, EditIcon, UploadIcon } from "@pongpakbn/icons";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const VARIANT_CLASS = {
  default: "border-border-subtle bg-background-subtle dark:border-disabled-border",
  muted: "border-border-subtle bg-transparent",
} as const;

/**
 * Where a record came from or how it was paid. A quiet rectangular tag, deliberately unlike
 * StatusBadge (a tinted pill), so origin metadata is never mistaken for status.
 */
export function SourceTag({ label, icon, variant = "default", className }: {
  label: string;
  icon?: ReactNode;
  variant?: keyof typeof VARIANT_CLASS;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-control-sm border px-2 py-0.5 text-xs font-normal text-text-secondary", VARIANT_CLASS[variant], className)}>
      {icon}
      {label}
    </span>
  );
}

/** Small icon for a record source: statement imports, manual entry, chat/bot, or other. */
export function SourceIcon({ source }: { source?: string | null }) {
  const className = "size-3.5 shrink-0";
  if (source === "import_scb" || source === "import_csv") return <UploadIcon className={className} aria-hidden="true" />;
  if (source === "web") return <EditIcon className={className} aria-hidden="true" />;
  if (source) return <DatabaseIcon className={className} aria-hidden="true" />;
  return <CardsIcon className={className} aria-hidden="true" />;
}
