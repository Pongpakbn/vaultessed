import { api, ApiError, toApiError } from "@/lib/api-client";
import { statementRowId } from "@/domain/finance/statement-id";
import { assertValidExpenseInput } from "./expenses-core";
import { assertValidIncomeInput } from "./incomes-core";
import { CATEGORIES, INCOME_TYPES } from "@/lib/constants";
import type { StatementRow } from "@/lib/statements/types";
import type { BankCode } from "@/types/finance";

export type ImportableStatementRow = StatementRow & { category: string };

// The identity helper moved to the domain layer (the API computes the same ids); re-exported for existing callers.
export { statementRowId };

export async function importStatementRows(
  fingerprint: string,
  rows: ImportableStatementRow[],
  onSaved: (key: string, outcome: "saved" | "duplicate") => void,
  /** Tag each newly saved row with this account (rows skipped as already imported keep their tag). */
  accountId: string | null = null,
  /** The bank whose parser read the file. */
  bank: BankCode = "SCB",
  /** Called after each row is handled (saved or skipped), so a long import can show how far it is. */
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(fingerprint) || rows.length === 0 || rows.length > 2000) throw new Error("The import data is not valid");
  if (new Set(rows.map(r => r.key)).size !== rows.length) throw new Error("The import contains duplicate entries");
  // Validate the entire selection before the first write.
  for (const row of rows) {
    if (!Number.isInteger(row.page) || row.page < 1 || row.page > 100 || row.key.split(":")[0] !== String(row.page) || !row.rawText?.trim() || row.rawText.length > 20000 || !row.description?.trim() || row.description.length > 10000) throw new Error("The original entry data is incomplete");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || Number.isNaN(Date.parse(row.date)) || new Date(row.date).toISOString().slice(0, 10) !== row.date || !/^\d+:\d+$/.test(row.key)) throw new Error("The date or entry details are not valid");
    if (row.direction === "expense") {
      if (!(CATEGORIES as readonly string[]).includes(row.category)) throw new Error("Choose an expense category");
      assertValidExpenseInput({ amount: row.amount, expenseDate: row.date, category: row.category });
    } else if (row.direction === "income") {
      if (!(INCOME_TYPES as readonly string[]).includes(row.category)) throw new Error("Choose an income type");
      assertValidIncomeInput({ amount: row.amount, incomeDate: row.date, incomeType: row.category });
    } else throw new Error("Set the direction (in or out) before saving");
  }
  let response;
  try {
    const res = await api.statements.import.$post({ json: { fingerprint, bank, accountId, rows: rows.map(row => ({ key: row.key, page: row.page, date: row.date, description: row.description, amount: row.amount, direction: row.direction, balance: row.balance, rawText: row.rawText, category: row.category, ...(row.occurredAt ? { occurredAt: row.occurredAt } : {}) })) } });
    if (!res.ok) throw await toApiError(res);
    response = await res.json();
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) throw new Error("Please sign in before saving a statement");
      // The whole statement is one transaction: a failure saved nothing, so running the same file again is safe.
      if (error.status === 400 && !error.pgCode) throw new Error(error.message);
      if (error.code === "MIGRATION_MISSING" || ["23514", "22P02"].includes(error.pgCode ?? "")) throw new Error("Could not save the original statement data. Check that the database is fully updated");
    }
    throw new Error("Could not save. Please try again. Nothing has been saved yet");
  }
  response.results.forEach(({ key, outcome }, index) => { onSaved(key, outcome); onProgress?.(index + 1, rows.length); });
}
