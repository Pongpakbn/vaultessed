import { resolveAuthContext } from "./auth-context";
import { readAllRows } from "./read-all";
import type { BankCode } from "@/types/finance";
import { statementRowId, type ImportableStatementRow } from "./statement-import";

export type DuplicateCandidate = {
  id: string;
  date: string;
  amount: number;
  description: string;
  source: string;
};
export type StatementDuplicates = Record<string, DuplicateCandidate[]>;

type ExistingRow = {
  id: string;
  amount: number | string;
  expense_date?: string;
  income_date?: string;
  merchant_name?: string | null;
  note?: string | null;
  income_type?: string;
  source: string;
  status?: string;
};

/** Same direction, calendar date and satang amount is a warning, never proof.
 * Exact identities from this PDF are handled separately by the importer. */
export async function findStatementDuplicates(
  fingerprint: string,
  rows: ImportableStatementRow[],
  bank: BankCode = "SCB",
): Promise<StatementDuplicates> {
  if (!rows.length) return {};
  const ctx = await resolveAuthContext();
  if (!ctx.ok) throw new Error("กรุณาเข้าสู่ระบบก่อนตรวจรายการซ้ำ");
  const dates = rows.map(row => row.date).sort();
  const result: StatementDuplicates = {};
  await Promise.all((["expense", "income"] as const).map(async direction => {
    const selection = rows.filter(row => row.direction === direction);
    if (!selection.length) return;
    const table = direction === "expense" ? "expenses" : "incomes";
    const dateColumn = direction === "expense" ? "expense_date" : "income_date";
    const columns = direction === "expense"
      ? "id,amount,expense_date,merchant_name,note,source,status"
      : "id,amount,income_date,income_type,note,source";
    const existing = await readAllRows<ExistingRow>((from, to) => ctx.supabase
      .from(table).select(columns).eq("user_id", ctx.user.id)
      .gte(dateColumn, dates[0]).lte(dateColumn, dates[dates.length - 1])
      .order("id").range(from, to));
    const byAmountAndDate = new Map<string, ExistingRow[]>();
    for (const item of existing) {
      if (item.status === "cancelled") continue;
      const date = item.expense_date ?? item.income_date;
      const key = `${date}:${Math.round(Number(item.amount) * 100)}`;
      byAmountAndDate.set(key, [...(byAmountAndDate.get(key) ?? []), item]);
    }
    await Promise.all(selection.map(async row => {
      const ownId = await statementRowId(ctx.user.id, fingerprint, row.key, bank);
      const matches = byAmountAndDate.get(`${row.date}:${Math.round(row.amount * 100)}`) ?? [];
      // Already imported rows will be skipped automatically, not reviewed again.
      if (matches.some(item => item.id === ownId)) return;
      const candidates = matches.map(item => ({
        id: item.id, date: row.date, amount: Number(item.amount), source: item.source,
        description: item.merchant_name || item.note || item.income_type || "รายการเดิม",
      }));
      if (candidates.length) result[row.key] = candidates;
    }));
  }));
  return result;
}
