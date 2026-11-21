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
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** Sub-section switch (e.g. รายจ่าย / รายรับ) drawn under the title row, never above it. */
  tabs?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-64 flex-1">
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
