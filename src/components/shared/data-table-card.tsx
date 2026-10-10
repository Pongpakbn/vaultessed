import { Card } from "@/components/ui/card";

/** The card every list page puts its table in: a summary line on top, the rows, then the pager. */
export function DataTableCard({
  summary,
  children,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-0 py-0">
      <p className="border-b px-4 py-3 text-sm text-muted-foreground">{summary}</p>
      {children}
    </Card>
  );
}
