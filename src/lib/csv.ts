// CSV in both directions (RFC 4180). Pure functions only — no DOM, no
// Supabase — so the same module serves the export buttons, the import
// page and the tests.

export type CsvCell = string | number;

/** A parsed file: the first record as headers, the rest as rows. */
export type CsvTable = { headers: string[]; rows: string[][] };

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

/** Parses RFC 4180 text: quoted fields may hold commas, newlines and
 *  doubled quotes. Accepts CRLF or LF, strips a leading BOM, and drops
 *  blank lines (a trailing newline included). */
export function parseCsv(text: string): CsvTable {
  const input = text.startsWith(BOM) ? text.slice(1) : text;
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;

  const endField = () => {
    record.push(field);
    field = "";
  };
  const endRecord = () => {
    endField();
    if (record.length > 1 || record[0] !== "") records.push(record);
    record = [];
  };

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (inQuotes) {
      if (char !== '"') field += char;
      else if (input[i + 1] === '"') {
        field += '"';
        i++;
      } else inQuotes = false;
    } else if (char === '"') inQuotes = true;
    else if (char === ",") endField();
    else if (char === "\n") endRecord();
    else if (char === "\r") {
      if (input[i + 1] === "\n") i++;
      endRecord();
    } else field += char;
  }
  if (field !== "" || record.length > 0) endRecord();

  const [headers = [], ...rows] = records;
  return { headers, rows };
}
