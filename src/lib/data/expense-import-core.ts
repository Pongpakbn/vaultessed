// CSV import — the pure half. Money going out becomes an expense, money
// coming in an income. A parsed CsvTable goes through three steps, each
// a plain function the page and the tests share:
//
//   guessMapping(headers)                 → ColumnMapping (user may edit)
//   extractRows(table, mapping, sign, today) → ExtractedRow[]
//   classifyRows(extracted, existing)     → ImportRow[]
//
// Duplicate detection needs the user's expenses and incomes around the
// file's dates; candidateDateRange says which window to fetch once.

import type { CsvTable } from "@/lib/csv";
import {
  CATEGORIES,
  INCOME_TYPES,
  MAX_MERCHANT_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_TRANSACTION_AMOUNT,
  type Category,
  type IncomeType,
} from "@/lib/constants";
import { isRealIsoDate } from "@/lib/dates";
import { addDaysISO, daysBetweenISO } from "@/lib/finance-calc";

/** Mirrors the row cap in import_transactions (migration 027). */
export const MAX_IMPORT_ROWS = 2000;

// ---------- Column mapping ----------

export type AmountMapping =
  | { kind: "signed"; column: number }
  | { kind: "split"; debit: number; credit: number };

export type ColumnMapping = {
  date: number;
  description: number | null;
  amount: AmountMapping;
};

/** Which sign marks money going out in a signed amount column. Bank
 *  statements write withdrawals negative; expense sheets often don't. */
export type SignConvention = "negative_is_expense" | "positive_is_expense";

const HEADER_HINTS = {
  date: ["วันที่", "date", "วัน"],
  // Thai bank statements carry both: "รายการ" is the transaction type,
  // "รายละเอียด" names the other party, which is what the user wants.
  description: ["รายละเอียด", "description", "detail", "merchant", "ร้าน", "รายการ", "บันทึก", "memo"],
  amount: ["จำนวนเงิน", "amount", "ยอด", "จำนวน"],
  debit: ["ถอน", "debit", "withdrawal", "จ่าย"],
  credit: ["ฝาก", "credit", "deposit", "รับ"],
} as const;

// "ยอดคงเหลือ" contains the amount hint "ยอด" but is the running balance.
const BALANCE_HEADER = /คงเหลือ|balance/;

function findColumn(headers: string[], hints: readonly string[], taken: Set<number>): number | null {
  const normalized = headers.map((h) => h.trim().toLowerCase());
  for (const hint of hints) {
    const index = normalized.findIndex(
      (h, i) => !taken.has(i) && !BALANCE_HEADER.test(h) && h.includes(hint)
    );
    if (index !== -1) return index;
  }
  return null;
}

/** Guesses columns from Thai/English header names. Never fails: a
 *  column it cannot place falls back to a position the user can fix. */
export function guessMapping(headers: string[]): ColumnMapping {
  const taken = new Set<number>();
  const claim = (hints: readonly string[]) => {
    const index = findColumn(headers, hints, taken);
    if (index !== null) taken.add(index);
    return index;
  };

  const date = claim(HEADER_HINTS.date) ?? 0;
  taken.add(date);
  const debit = claim(HEADER_HINTS.debit);
  const credit = claim(HEADER_HINTS.credit);
  const amountColumn = debit !== null && credit !== null ? null : claim(HEADER_HINTS.amount);
  const description = claim(HEADER_HINTS.description);

  const amount: AmountMapping =
    debit !== null && credit !== null
      ? { kind: "split", debit, credit }
      : { kind: "signed", column: amountColumn ?? debit ?? Math.max(headers.length - 1, 0) };

  return { date, description, amount };
}

// ---------- Cell parsing ----------

const ISO_DATE = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T].*)?$/;
const DMY_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s.*)?$/;

const pad2 = (n: number) => String(n).padStart(2, "0");

function toCommonEra(year: number): number {
  return year > 2400 ? year - 543 : year;
}

/** Two-digit years: Thai banks print the Buddhist year ("69" = 2569 =
 *  2026). BE 2543–2593 covers CE 2000–2050, so 43–99 reads as BE and
 *  00–42 as CE. */
function expandTwoDigitYear(yy: number): number {
  return yy >= 43 ? 2500 + yy - 543 : 2000 + yy;
}

/** YYYY-MM-DD, DD/MM/YYYY or DD/MM/YY (Buddhist or Common Era, a
 *  trailing time ignored) → ISO date, or null. */
export function parseDate(text: string): string | null {
  const value = text.trim();
  let year: number;
  let month: number;
  let day: number;

  const iso = ISO_DATE.exec(value);
  const dmy = iso ? null : DMY_DATE.exec(value);
  if (iso) {
    year = toCommonEra(Number(iso[1]));
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else if (dmy) {
    day = Number(dmy[1]);
    month = Number(dmy[2]);
    year =
      dmy[3].length === 2 ? expandTwoDigitYear(Number(dmy[3])) : toCommonEra(Number(dmy[3]));
  } else {
    return null;
  }

  const result = `${year}-${pad2(month)}-${pad2(day)}`;
  return isRealIsoDate(result) ? result : null;
}

/** "1,250.50", "฿-89", "(120.00)" → number; empty or unreadable → null. */
export function parseAmount(text: string): number | null {
  let value = text.replace(/[,\s฿]/g, "").replace(/^THB|THB$/i, "");
  if (value === "") return null;
  let sign = 1;
  if (/^\(.*\)$/.test(value)) {
    sign = -1;
    value = value.slice(1, -1);
  }
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(value)) return null;
  return sign * Number(value);
}

// ---------- Category guess ----------

// Checked in order; the first category with a matching keyword wins
// (food delivery before transport so "GrabFood" is not a ride).
const CATEGORY_KEYWORDS: readonly (readonly [Category, readonly string[]])[] = [
  ["อาหาร", ["grabfood", "lineman", "line man", "foodpanda", "7-eleven", "7-11", "เซเว่น", "cafe", "coffee", "กาแฟ", "starbucks", "อเมซอน", "ร้านอาหาร", "kfc", "mcdonald"]],
  ["เดินทาง", ["grab", "bolt", "bts", "mrt", "taxi", "แท็กซี่", "ปตท", "ptt", "shell", "บางจาก", "bangchak", "esso", "น้ำมัน", "ทางด่วน", "easy pass"]],
  ["ช้อปปิ้ง", ["shopee", "lazada", "central", "เซ็นทรัล", "uniqlo", "ikea", "big c", "บิ๊กซี", "lotus", "โลตัส", "makro", "แม็คโคร"]],
  ["บิล", ["การไฟฟ้า", "การประปา", "ค่าไฟ", "ค่าน้ำ", "3bb", "truemove", "true move", "dtac", "ais fibre", "ค่าโทรศัพท์", "อินเทอร์เน็ต"]],
  ["สุขภาพ", ["โรงพยาบาล", "hospital", "clinic", "คลินิก", "ร้านยา", "pharmacy", "watsons", "boots"]],
  ["บันเทิง", ["netflix", "spotify", "youtube", "disney", "major", "sf cinema", "steam"]],
  ["การศึกษา", ["ค่าเทอม", "tuition", "udemy", "coursera", "หนังสือ", "book"]],
  ["ที่อยู่อาศัย", ["ค่าเช่า", "rent", "หอพัก", "คอนโด", "condo", "นิติบุคคล"]],
];

export const FALLBACK_CATEGORY: Category = "อื่น ๆ";

export function guessCategory(description: string): Category {
  const text = description.toLowerCase();
  const hit = CATEGORY_KEYWORDS.find(([, words]) => words.some((w) => text.includes(w)));
  return hit ? hit[0] : FALLBACK_CATEGORY;
}

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

// ---------- Income type guess ----------

const INCOME_TYPE_KEYWORDS: readonly (readonly [IncomeType, readonly string[]])[] = [
  ["เงินเดือน", ["เงินเดือน", "salary", "payroll"]],
  ["โบนัส", ["โบนัส", "bonus"]],
  ["ดอกเบี้ย/เงินปันผล", ["ดอกเบี้ย", "interest", "เงินปันผล", "dividend"]],
];

export const FALLBACK_INCOME_TYPE: IncomeType = "อื่น ๆ";

export function guessIncomeType(description: string): IncomeType {
  const text = description.toLowerCase();
  const hit = INCOME_TYPE_KEYWORDS.find(([, words]) => words.some((w) => text.includes(w)));
  return hit ? hit[0] : FALLBACK_INCOME_TYPE;
}

export function isIncomeType(value: string): value is IncomeType {
  return (INCOME_TYPES as readonly string[]).includes(value);
}

// ---------- Rows ----------

/** Money out of the account is an expense, money in an income. */
export type Direction = "expense" | "income";

/** What a row is recorded as: an expense in a category, or an income
 *  of a type. */
export type Classification =
  | { direction: "expense"; category: Category }
  | { direction: "income"; incomeType: IncomeType };

/** One file row to import. `hashKey` is what import_hash is computed
 *  from. */
export type Candidate = {
  /** 1-based data row number in the file (header excluded). */
  line: number;
  date: string;
  amount: number;
  description: string;
  hashKey: string;
} & Classification;

export type ExtractedRow =
  | ({ kind: "candidate" } & Candidate)
  | {
      kind: "skipped";
      line: number;
      reason: "zero";
      date: string;
      amount: number;
      description: string;
    }
  | { kind: "invalid"; line: number; reason: string; text: string };

/** A recorded expense or income a file row could be a copy of. */
export type ExistingTransaction = {
  id: string;
  direction: Direction;
  amount: number;
  date: string;
  /** The merchant of an expense, the type of an income. */
  label: string | null;
  source: string;
};

/** What the user decides per row: whether to import it, and as what. */
export type RowChoice = { include: boolean } & Classification;

export type ImportRow =
  | ({ kind: "ready"; include: boolean } & Candidate)
  | ({ kind: "duplicate"; include: boolean; match: ExistingTransaction } & Candidate)
  | Extract<ExtractedRow, { kind: "skipped" | "invalid" }>;

export type IncludableRow = Extract<ImportRow, { kind: "ready" | "duplicate" }>;

export function isIncludable(row: ImportRow): row is IncludableRow {
  return row.kind === "ready" || row.kind === "duplicate";
}

export function choiceOf(row: IncludableRow): RowChoice {
  return row.direction === "expense"
    ? { include: row.include, direction: "expense", category: row.category }
    : { include: row.include, direction: "income", incomeType: row.incomeType };
}

/** The row with the user's choice applied. A choice made for the other
 *  direction (the mapping changed since) is ignored. */
export function withChoice(row: ImportRow, choice: RowChoice | undefined): ImportRow {
  if (!choice || !isIncludable(row)) return row;
  if (row.direction === "expense" && choice.direction === "expense") {
    return { ...row, include: choice.include, category: choice.category };
  }
  if (row.direction === "income" && choice.direction === "income") {
    return { ...row, include: choice.include, incomeType: choice.incomeType };
  }
  return row;
}

function normalizeDescription(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

function cell(row: string[], index: number | null): string {
  return index === null ? "" : (row[index] ?? "").trim();
}

/** Turns file rows into expense and income candidates, zero rows to
 *  skip, and rows that cannot be read. `today` (YYYY-MM-DD, Bangkok)
 *  bounds the date the same way import_transactions does. */
export function extractRows(
  table: CsvTable,
  mapping: ColumnMapping,
  sign: SignConvention,
  today: string
): ExtractedRow[] {
  const occurrences = new Map<string, number>();
  const latest = addDaysISO(today, 1);

  return table.rows.map((row, index): ExtractedRow => {
    const line = index + 1;
    const description = normalizeDescription(cell(row, mapping.description));
    const invalid = (reason: string): ExtractedRow => ({
      kind: "invalid",
      line,
      reason,
      text: row.join(" · "),
    });

    const date = parseDate(cell(row, mapping.date));
    if (!date) return invalid("อ่านวันที่ไม่ได้");
    if (date < "2000-01-01" || date > latest) {
      return invalid("วันที่อยู่นอกช่วงที่นำเข้าได้");
    }

    let outgoing: number;
    if (mapping.amount.kind === "signed") {
      const raw = cell(row, mapping.amount.column);
      const value = parseAmount(raw);
      if (value === null) return invalid(raw ? "อ่านจำนวนเงินไม่ได้" : "ไม่มีจำนวนเงิน");
      outgoing = sign === "negative_is_expense" ? -value : value;
    } else {
      const debitRaw = cell(row, mapping.amount.debit);
      const creditRaw = cell(row, mapping.amount.credit);
      const debit = debitRaw ? parseAmount(debitRaw) : 0;
      const credit = creditRaw ? parseAmount(creditRaw) : 0;
      if (debit === null || credit === null) return invalid("อ่านจำนวนเงินไม่ได้");
      outgoing = Math.abs(debit) > 0 ? Math.abs(debit) : -Math.abs(credit);
    }

    const amount = Math.abs(outgoing);
    if (amount === 0) {
      return { kind: "skipped", line, reason: "zero", date, amount, description };
    }
    if (amount > MAX_TRANSACTION_AMOUNT) return invalid("จำนวนเงินสูงเกินไป");
    if (Math.round(amount * 100) / 100 !== amount) {
      return invalid("จำนวนเงินมีทศนิยมเกิน 2 ตำแหน่ง");
    }

    // Expense keys keep the format files were first imported with, so
    // those files stay idempotent; income keys get a prefix and so their
    // own occurrence count.
    const direction: Direction = outgoing > 0 ? "expense" : "income";
    const key = `${direction === "income" ? "income|" : ""}${date}|${amount.toFixed(2)}|${description.toLowerCase()}`;
    const n = occurrences.get(key) ?? 0;
    occurrences.set(key, n + 1);
    const base = { kind: "candidate" as const, line, date, amount, hashKey: `${key}|${n}` };

    return direction === "expense"
      ? {
          ...base,
          direction,
          description: description.slice(0, MAX_MERCHANT_LENGTH),
          category: guessCategory(description),
        }
      : {
          ...base,
          direction,
          description: description.slice(0, MAX_NOTE_LENGTH),
          incomeType: guessIncomeType(description),
        };
  });
}

/** The window of existing expenses and incomes to fetch for duplicate
 *  detection: earliest candidate − 1 day through latest + 1 day, or null
 *  when the file has no candidates. */
export function candidateDateRange(rows: ExtractedRow[]): { from: string; to: string } | null {
  const dates = rows.flatMap((r) => (r.kind === "candidate" ? [r.date] : [])).sort();
  if (dates.length === 0) return null;
  return { from: addDaysISO(dates[0], -1), to: addDaysISO(dates[dates.length - 1], 1) };
}

/**
 * Marks each candidate ready or duplicate. A duplicate is an existing
 * record of the same direction (a non-cancelled expense, or an income)
 * with the same amount dated within ±1 day. Matching is one-to-one: an
 * existing record absorbs at most one file row, so two identical
 * coffees against one recorded coffee leave the second ready. A
 * same-day match is preferred over a neighbouring day.
 */
export function classifyRows(rows: ExtractedRow[], existing: ExistingTransaction[]): ImportRow[] {
  const unused = [...existing];
  return rows.map((row): ImportRow => {
    if (row.kind !== "candidate") return row;

    let best = -1;
    let bestGap = Infinity;
    unused.forEach((e, i) => {
      if (e.direction !== row.direction || e.amount !== row.amount) return;
      const gap = Math.abs(daysBetweenISO(e.date, row.date));
      if (gap <= 1 && gap < bestGap) {
        best = i;
        bestGap = gap;
      }
    });
    if (best === -1) return { ...row, kind: "ready", include: true };
    const [match] = unused.splice(best, 1);
    return { ...row, kind: "duplicate", match, include: false };
  });
}

export type ImportSummary = {
  /** Ticked rows per direction. */
  included: Record<Direction, number>;
  duplicates: number;
  /** Zero and unreadable rows. */
  skipped: number;
};

/** Counts for "จะนำเข้า รายจ่าย N · รายรับ M · ซ้ำ D · ข้าม K". */
export function summarize(rows: ImportRow[]): ImportSummary {
  const summary: ImportSummary = { included: { expense: 0, income: 0 }, duplicates: 0, skipped: 0 };
  for (const row of rows) {
    if (isIncludable(row) && row.include) summary.included[row.direction]++;
    if (row.kind === "duplicate") summary.duplicates++;
    if (row.kind === "skipped" || row.kind === "invalid") summary.skipped++;
  }
  return summary;
}

/** SHA-256 hex of a row's hashKey (Web Crypto: browser and Node). */
export async function importHash(hashKey: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(hashKey));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
