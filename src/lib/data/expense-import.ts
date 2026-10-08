// CSV import data access: the duplicate-check read, the batch write
// through import_expenses (migration 026), and batch listing/undo.
// Errors are ExpensesError so the page reuses expensesErrorMessage.

import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveAuthContext } from "@/lib/data/auth-context";
import {
  importHash,
  MAX_IMPORT_ROWS,
  type ExistingExpense,
  type IncludableRow,
} from "@/lib/data/expense-import-core";
import { ExpensesError, toExpensesError } from "@/lib/data/expenses-core";
import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/supabase/env";
import type { ExpenseSource } from "@/types/finance";

export type ImportBatch = {
  id: string;
  fileName: string;
  rowCount: number;
  createdAt: string;
};

export type ImportResult = {
  /** null when every row had been imported before (no batch kept). */
  batchId: string | null;
  inserted: number;
  skipped: number;
};

async function requireAuthContext(): Promise<{ supabase: SupabaseClient; userId: string }> {
  const ctx = await resolveAuthContext();
  if (!ctx.ok) {
    throw new ExpensesError(
      ctx.reason,
      ctx.reason === "not_configured"
        ? SUPABASE_NOT_CONFIGURED_MESSAGE
        : "CSV import requires a signed-in user"
    );
  }
  return { supabase: ctx.supabase, userId: ctx.user.id };
}

const PAGE = 1000;

type DuplicateCheckRow = {
  id: string;
  amount: number | string;
  expense_date: string;
  merchant_name: string | null;
  source: ExpenseSource;
};

/** Own non-cancelled expenses dated from..to (inclusive), the pool a
 *  file row may duplicate. */
export async function getExpensesForDuplicateCheck(range: {
  from: string;
  to: string;
}): Promise<ExistingExpense[]> {
  const { supabase } = await requireAuthContext();
  const rows: DuplicateCheckRow[] = [];
  // PostgREST caps a response (1,000 rows by default); a year-long
  // statement can span more expenses than that.
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase
      .from("expenses")
      .select("id, amount, expense_date, merchant_name, source")
      .neq("status", "cancelled")
      .gte("expense_date", range.from)
      .lte("expense_date", range.to)
      .order("id")
      .range(offset, offset + PAGE - 1);
    if (error) throw toExpensesError(error);
    rows.push(...(data as DuplicateCheckRow[]));
    if (data.length < PAGE) break;
  }
  return rows.map((row) => ({
    id: row.id,
    amount: Number(row.amount),
    expenseDate: row.expense_date,
    merchantName: row.merchant_name,
    source: row.source,
  }));
}

/** Maps the exceptions import_expenses raises to typed errors. */
function rpcError(message: string | undefined): ExpensesError | null {
  switch (message) {
    case "not_authenticated":
      return new ExpensesError("not_authenticated", "not signed in");
    case "invalid_rows":
    case "invalid_row_count":
      return new ExpensesError(
        "invalid_input",
        `นำเข้าได้ครั้งละ 1–${MAX_IMPORT_ROWS} รายการ`
      );
    case "invalid_row":
      return new ExpensesError("invalid_input", "มีรายการที่วันที่หรือจำนวนเงินไม่ถูกต้อง");
    default:
      return null;
  }
}

/** Writes the rows as one batch in a single transaction. Rows whose
 *  hash was imported before are skipped by the database. */
export async function importExpenses(
  fileName: string,
  rows: IncludableRow[]
): Promise<ImportResult> {
  if (rows.length === 0 || rows.length > MAX_IMPORT_ROWS) {
    throw rpcError("invalid_row_count");
  }
  const { supabase } = await requireAuthContext();
  const payload = await Promise.all(
    rows.map(async (row) => ({
      expense_date: row.expenseDate,
      amount: row.amount,
      merchant_name: row.description,
      category: row.category,
      import_hash: await importHash(row.hashKey),
    }))
  );
  const { data, error } = await supabase.rpc("import_expenses", {
    p_file_name: fileName,
    p_rows: payload,
  });
  if (error) throw rpcError(error.message) ?? toExpensesError(error);
  const result = data as { batch_id: string | null; inserted: number; skipped: number };
  return { batchId: result.batch_id, inserted: result.inserted, skipped: result.skipped };
}

/** The newest import batches, most recent first. */
export async function listImportBatches(limit = 10): Promise<ImportBatch[]> {
  const { supabase } = await requireAuthContext();
  const { data, error } = await supabase
    .from("import_batches")
    .select("id, file_name, row_count, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw toExpensesError(error);
  return (
    data as { id: string; file_name: string; row_count: number; created_at: string }[]
  ).map((row) => ({
    id: row.id,
    fileName: row.file_name,
    rowCount: row.row_count,
    createdAt: row.created_at,
  }));
}

/** Undoes an import: deleting the batch cascades to its expenses. */
export async function undoImportBatch(id: string): Promise<void> {
  const { supabase, userId } = await requireAuthContext();
  const { data, error } = await supabase
    .from("import_batches")
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error) throw toExpensesError(error);
  if (!data || data.length === 0) {
    throw new ExpensesError("not_found", "Import batch not found (or not owned by the current user)");
  }
}
