import { ChevronLeftIcon } from "@pongpakbn/icons";
import Link from "next/link";

/**
 * Standard page heading: title, optional description, and an optional
 * action slot (e.g. an "เพิ่มรายการ" button) aligned to the right on
 * wider screens.
 */
export function PageHeader({
  title,
  description,
  action,
  tabs,
  back,
}: {
  title: string;
  /** A page reached from inside another section (e.g. /balance-review from settings) links back to it above the title. */
  back?: { href: string; label: string };
  description?: string;
  action?: React.ReactNode;
  /** Sub-section switch (e.g. รายจ่าย / รายรับ) drawn under the title row, never above it. */
  tabs?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
    {back ? (
      <Link href={back.href} className="-ml-1 mb-2 inline-flex min-h-9 items-center gap-1 rounded-control-md px-1 text-sm text-text-secondary transition-colors hover:text-text-primary">
        <ChevronLeftIcon className="size-4" aria-hidden="true" />
        {back.label}
      </Link>
    ) : null}
    {/* Phones stack the title over the action: side by side, the action squeezed the description into five lines. */}
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-x-4 sm:gap-y-2">
      <div className="min-w-0 flex-1">
        <h1 className="text-heading-md sm:text-heading-lg">{title}</h1>
        {description ? (
          <p className="mt-1 text-sm text-text-secondary">{description}</p>
        ) : null}
      </div>
      {action ? <div className="max-w-full shrink-0">{action}</div> : null}
    </div>
    {tabs ? <div className="mt-4">{tabs}</div> : null}
    </div>
  );
}
