import type { BankCode } from "@/types/finance";

export type StatementKind = "deposit" | "credit_card";

/** Where each bank's rows are stored: the expense/income `source`, the label in notes, and the row-id prefix. */
export const BANKS: Record<BankCode, { source: string; label: string; idPrefix: string }> = {
  SCB: { source: "import_scb", label: "SCB", idPrefix: "scb-statement" },
};

/** PDF text coordinates are retained so a credit is never guessed from a description. */
export type StatementText = { text: string; x: number; y: number; width: number };
export type StatementPage = { number: number; items: StatementText[] };
export type StatementRow = {
  key: string;
  page: number;
  date: string;
  description: string;
  amount: number;
  direction: "income" | "expense" | "unknown";
  balance: number | null;
  rawText: string;
  occurredAt?: string;
};
export type StatementPreview = {
  rows: StatementRow[];
  warnings: string[];
  pages: number;
  text: string;
  validation: StatementValidation;
  /** Last 4 digits of the account number printed in the statement, used to suggest the account. */
  accountLast4: string | null;
  /** Set by the parser that read the file (parseScbStatement itself leaves them out). */
  bank?: BankCode;
  kind?: StatementKind;
  /** Credit-card statements only: the closing date, the payment due date and the amount due printed on it. */
  statementDate?: string | null;
  dueDate?: string | null;
  totalDue?: number | null;
};

export type StatementValidation = {
  status: "matched" | "partial" | "mismatch";
  detectedRows: number;
  unreadRows: number;
  unknownRows: number;
  checkedBalances: number;
  mismatchedBalances: number;
  openingBalance: number | null;
  closingBalance: number | null;
  expectedClosingBalance: number | null;
  incomeTotal: number;
  expenseTotal: number;
  declaredIncomeTotal: number | null;
  declaredExpenseTotal: number | null;
  outOfOrder: boolean;
  canImport: boolean;
};

/**
 * One bank's statement reader. `detect` looks only at the text in the document header, never at the file name,
 * and `parse` returns the same preview for every bank so the rest of the importer does not care which one ran.
 */
export interface StatementParser {
  bank: BankCode;
  kind: StatementKind;
  detect(pages: StatementPage[]): boolean;
  parse(pages: StatementPage[]): StatementPreview;
}
