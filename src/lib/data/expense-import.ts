// CSV import data access: the duplicate-check read, the batch write
// through import_transactions (migration 027), and batch listing/undo.
// Errors are ExpensesError so the page reuses expensesErrorMessage.

import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveAuthContext } from "@/lib/data/auth-context";
import {
  importHash,
  MAX_IMPORT_ROWS,
  type ExistingTransaction,
  type IncludableRow,
} from "@/lib/data/expense-import-core";
import { ExpensesError, toExpensesError } from "@/lib/data/expenses-core";
import { SUPABASE_NOT_CONFIGURED_MESSAGE } from "@/lib/supabase/env";

export type ImportBatch = {
  id: string;
  fileName: string;
  rowCount: number;
  createdAt: string;
};

export type ImportResult = {
  /** null when every row had been imported before (no batch kept). */
  batchId: string | null;
  expensesInserted: number;
  incomesInserted: number;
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

/** Every page of a query. PostgREST caps a response (1,000 rows by
 *  default); a year-long statement can span more rows than that. */
async function readAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await page(offset, offset + PAGE - 1);
    if (error) throw toExpensesError(error);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return rows;
  }
}

type ExpenseCheckRow = {
  id: string;
  amount: number | string;
  expense_date: string;
  merchant_name: string | null;
  source: string;
};

type IncomeCheckRow = {
  id: string;
  amount: number | string;
  income_date: string;
  income_type: string;
  source: string;
};

/** Own non-cancelled expenses and own incomes dated from..to
 *  (inclusive), the pool a file row may duplicate. */
export async function getTransactionsForDuplicateCheck(range: {
  from: string;
  to: string;
}): Promise<ExistingTransaction[]> {
  const { supabase } = await requireAuthContext();
  const [expenses, incomes] = await Promise.all([
    readAllPages<ExpenseCheckRow>((from, to) =>
      supabase
        .from("expenses")
        .select("id, amount, expense_date, merchant_name, source")
        .neq("status", "cancelled")
        .gte("expense_date", range.from)
        .lte("expense_date", range.to)
        .order("id")
        .range(from, to)
    ),
    readAllPages<IncomeCheckRow>((from, to) =>
      supabase
        .from("incomes")
        .select("id, amount, income_date, income_type, source")
        .gte("income_date", range.from)
        .lte("income_date", range.to)
        .order("id")
        .range(from, to)
    ),
  ]);
  return [
    ...expenses.map((row): ExistingTransaction => ({
      id: row.id,
      direction: "expense",
      amount: Number(row.amount),
      date: row.expense_date,
      label: row.merchant_name,
      source: row.source,
    })),
    ...incomes.map((row): ExistingTransaction => ({
      id: row.id,
      direction: "income",
      amount: Number(row.amount),
      date: row.income_date,
      label: row.income_type,
      source: row.source,
    })),
  ];
}

/** Maps the exceptions import_transactions raises to typed errors. */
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

/** Writes the rows, expenses and incomes, as one batch in a single
 *  transaction. Rows whose hash was imported before are skipped by the
 *  database. */
export async function importTransactions(
  fileName: string,
  rows: IncludableRow[]
): Promise<ImportResult> {
  if (rows.length === 0 || rows.length > MAX_IMPORT_ROWS) {
    throw rpcError("invalid_row_count");
  }
  const { supabase } = await requireAuthContext();
  const hashes = await Promise.all(rows.map((row) => importHash(row.hashKey)));
  const expenses: Record<string, unknown>[] = [];
  const incomes: Record<string, unknown>[] = [];
  for (const [i, row] of rows.entries()) {
    const import_hash = hashes[i];
    if (row.direction === "expense") {
      expenses.push({
        expense_date: row.date,
        amount: row.amount,
        merchant_name: row.description,
        category: row.category,
        import_hash,
      });
    } else {
      incomes.push({
        income_date: row.date,
        amount: row.amount,
        income_type: row.incomeType,
        note: row.description,
        import_hash,
      });
    }
  }
  const { data, error } = await supabase.rpc("import_transactions", {
    p_file_name: fileName,
    p_expenses: expenses,
    p_incomes: incomes,
  });
  if (error) throw rpcError(error.message) ?? toExpensesError(error);
  const result = data as {
    batch_id: string | null;
    expenses_inserted: number;
    incomes_inserted: number;
    skipped: number;
  };
  return {
    batchId: result.batch_id,
    expensesInserted: result.expenses_inserted,
    incomesInserted: result.incomes_inserted,
    skipped: result.skipped,
  };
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

/** Undoes an import: deleting the batch cascades to its expenses and
 *  incomes. */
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
