// CSV export (RFC 4180). Pure functions only — no DOM, no Supabase — so
// the same module serves the export buttons and the tests.

export type CsvCell = string | number;

const BOM = "\uFEFF";
const NEEDS_QUOTING = /[",\r\n]/;
// Excel/Sheets evaluate a text cell that starts with one of these as a
// formula, so a merchant name like "=HYPERLINK(...)" would run on open.
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

function encodeCell(cell: CsvCell): string {
  if (typeof cell === "number") return String(cell);
  const text = FORMULA_TRIGGER.test(cell) ? `'${cell}` : cell;
  return NEEDS_QUOTING.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Serializes a table with CRLF line endings and a BOM so Excel reads
 *  Thai text as UTF-8. Numbers are written raw; text is quoted when it
 *  needs to be and neutralized when it would start a formula. */
export function toCsv(header: string[], rows: CsvCell[][]): string {
  const lines = [header, ...rows].map((row) => row.map(encodeCell).join(","));
  return BOM + lines.join("\r\n") + "\r\n";
}
