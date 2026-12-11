import type { StatementOrigin } from "@/types/finance";

/** Also recognises records written by the first importer, before migration 031. */
export function isStatementRecord(row: { source: string; statementOrigin?: StatementOrigin | null; id: string; note: string | null }): boolean {
  return (row.source.startsWith("import_") && row.source !== "import_csv") || !!row.statementOrigin ||
    (row.source === "web" && row.id[14] === "5" && !!row.note?.startsWith("SCB Statement · "));
}
