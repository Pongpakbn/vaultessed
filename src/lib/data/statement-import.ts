import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveAuthContext } from "./auth-context";
import { assertValidExpenseInput } from "./expenses-core";
import { assertValidIncomeInput } from "./incomes-core";
import { CATEGORIES, INCOME_TYPES, MAX_MERCHANT_LENGTH, MAX_NOTE_LENGTH } from "@/lib/constants";
import { BANKS, type StatementRow } from "@/lib/statements/types";
import type { BankCode } from "@/types/finance";

export type ImportableStatementRow = StatementRow & { category: string };

/** Identity is independent of edited categories/direction and isolated per account. */
export async function statementRowId(userId: string, fingerprint: string, key: string, bank: BankCode = "SCB"): Promise<string> {
  // SCB keeps its original prefix so files imported before other banks existed are still recognised.
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${BANKS[bank].idPrefix}:${userId}:${fingerprint}:${key}`)));
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes.slice(0, 16)].map(b => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Stable row IDs make retries of the same PDF safe, including after a partial failure.
 * No file, password, or full extracted text enters this layer. */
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
  if (!/^[a-f0-9]{64}$/.test(fingerprint) || rows.length === 0 || rows.length > 2000) throw new Error("ข้อมูลนำเข้าไม่ถูกต้อง");
  if (new Set(rows.map(r => r.key)).size !== rows.length) throw new Error("มีรายการซ้ำในชุดนำเข้า");
  // Validate the entire selection before the first write.
  for (const row of rows) {
    if (!Number.isInteger(row.page) || row.page < 1 || row.page > 100 || row.key.split(":")[0] !== String(row.page) || !row.rawText?.trim() || row.rawText.length > 20000 || !row.description?.trim() || row.description.length > 10000) throw new Error("ข้อมูลต้นฉบับรายการไม่ครบถ้วน");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || Number.isNaN(Date.parse(row.date)) || new Date(row.date).toISOString().slice(0, 10) !== row.date || !/^\d+:\d+$/.test(row.key)) throw new Error("วันที่หรือข้อมูลรายการไม่ถูกต้อง");
    if (row.direction === "expense") {
      if (!(CATEGORIES as readonly string[]).includes(row.category)) throw new Error("กรุณาเลือกหมวดรายจ่าย");
      assertValidExpenseInput({ amount: row.amount, expenseDate: row.date, category: row.category });
    } else if (row.direction === "income") {
      if (!(INCOME_TYPES as readonly string[]).includes(row.category)) throw new Error("กรุณาเลือกประเภทรายรับ");
      assertValidIncomeInput({ amount: row.amount, incomeDate: row.date, incomeType: row.category });
    } else throw new Error("กรุณาแยกเงินเข้า–ออกก่อนบันทึก");
  }
  const ctx = await resolveAuthContext();
  if (!ctx.ok) throw new Error("กรุณาเข้าสู่ระบบก่อนบันทึก Statement");
  const ids = await Promise.all(rows.map(row => statementRowId(ctx.user.id, fingerprint, row.key, bank)));
  const alreadySaved = await findExistingIds(ctx.supabase, ctx.user.id, ids);
  let handled = 0;
  const handledRow = () => onProgress?.(++handled, rows.length);

  // Rows already present are only reported; an earlier import may have saved one but failed to tag it, so fill the account in
  // (never override one).
  const toInsert: { row: ImportableStatementRow; id: string }[] = [];
  const toTag: { row: ImportableStatementRow; id: string }[] = [];
  rows.forEach((row, index) => {
    if (alreadySaved.has(ids[index])) {
      onSaved(row.key, "duplicate");
      if (accountId) toTag.push({ row, id: ids[index] });
      handledRow();
    } else toInsert.push({ row, id: ids[index] });
  });

  // Why batches: one request per row (two lookups, an insert and a tag, run one after another) took minutes for a
  // 100-row statement. An array insert is one atomic statement, so a failed batch saves none of its rows and, because the
  // ids are stable, running the same file again picks up exactly where it stopped.
  for (const group of chunk(toInsert, INSERT_BATCH)) {
    const rowsOf = (direction: "expense" | "income") => group.filter(item => item.row.direction === direction).map(item => statementRecord(item, ctx.user.id, fingerprint, bank));
    const expenses = rowsOf("expense");
    const incomes = rowsOf("income");
    const results = await Promise.all([
      expenses.length ? ctx.supabase.from("expenses").insert(expenses) : { error: null },
      incomes.length ? ctx.supabase.from("incomes").insert(incomes) : { error: null },
    ]);
    const failure = results.find(r => r.error)?.error;
    if (failure) {
      // 23505: another tab or a retry saved some of these ids first. Count the batch as saved only when nothing else went wrong.
      if (failure.code !== "23505") {
        if (["PGRST204", "42703", "23514"].includes(failure.code)) throw new Error("บันทึกข้อมูลต้นฉบับ Statement ไม่สำเร็จ กรุณาตรวจสอบว่าอัปเดตฐานข้อมูลครบแล้ว");
        throw new Error("บันทึกไม่สำเร็จ กรุณาลองใหม่ รายการที่บันทึกสำเร็จแล้วจะไม่ถูกเพิ่มซ้ำ");
      }
      // Re-read which ids exist now and insert only the rest, one by one, so a single clash cannot hide the others.
      const nowSaved = await findExistingIds(ctx.supabase, ctx.user.id, group.map(item => item.id));
      for (const item of group) {
        if (nowSaved.has(item.id)) { onSaved(item.row.key, "duplicate"); handledRow(); continue; }
        const single = await insertOne(ctx.supabase, item, ctx.user.id, fingerprint, bank);
        if (single) throw new Error("บันทึกไม่สำเร็จ กรุณาลองใหม่ รายการที่บันทึกสำเร็จแล้วจะไม่ถูกเพิ่มซ้ำ");
        onSaved(item.row.key, "saved");
        if (accountId) toTag.push(item);
        handledRow();
      }
      continue;
    }
    for (const item of group) {
      onSaved(item.row.key, "saved");
      if (accountId) toTag.push(item);
      handledRow();
    }
  }

  if (accountId) {
    for (const group of chunk(toTag, TAG_PARALLEL)) {
      const tagged = await Promise.all(group.map(item => tagAccount(ctx.supabase, item, accountId)));
      if (tagged.some(error => error)) throw new Error("บันทึกรายการแล้ว แต่ระบุบัญชีไม่สำเร็จ รายการที่เหลือยังไม่ถูกบันทึก ระบุบัญชีให้รายการที่เหลือได้ด้วยการนำเข้าไฟล์เดิมซ้ำ");
    }
  }
}

const INSERT_BATCH = 50;
const LOOKUP_BATCH = 100;
const TAG_PARALLEL = 10;
const chunk = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
type Client = SupabaseClient;

/** Ids already in either table (so changing a classification cannot reimport an existing row). */
async function findExistingIds(supabase: Client, userId: string, ids: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (const group of chunk(ids, LOOKUP_BATCH)) {
    const results = await Promise.all(["expenses", "incomes"].map(table => supabase.from(table).select("id").eq("user_id", userId).in("id", group)));
    if (results.some(r => r.error)) throw new Error("ตรวจสอบรายการซ้ำไม่สำเร็จ กรุณาลองใหม่ รายการที่บันทึกแล้วจะไม่ถูกเพิ่มซ้ำ");
    for (const result of results) for (const row of (result.data ?? []) as { id: string }[]) found.add(row.id);
  }
  return found;
}

function statementRecord({ row, id }: { row: ImportableStatementRow; id: string }, userId: string, fingerprint: string, bank: BankCode): Record<string, unknown> {
  const common = { id, user_id: userId, amount: row.amount, source: BANKS[bank].source,
    note: `${BANKS[bank].label} Statement · ${row.description}`.slice(0, MAX_NOTE_LENGTH),
    statement_origin: {
      version: 1, bank, fingerprint, row_key: row.key, page: row.page,
      date: row.date, description: row.description, amount: row.amount,
      direction: row.direction, balance: row.balance, raw_text: row.rawText,
      ...(row.occurredAt ? { occurred_at: row.occurredAt } : {}),
    },
  };
  return row.direction === "expense"
    ? { ...common, expense_date: row.date, merchant_name: row.description.slice(0, MAX_MERCHANT_LENGTH), category: row.category, status: "confirmed", payment_method: null }
    : { ...common, income_date: row.date, income_type: row.category };
}

/** Inserts one row; returns its error, treating a clash on the id (already saved) as fine. */
async function insertOne(supabase: Client, item: { row: ImportableStatementRow; id: string }, userId: string, fingerprint: string, bank: BankCode) {
  const record = statementRecord(item, userId, fingerprint, bank);
  const { error } = item.row.direction === "expense" ? await supabase.from("expenses").insert(record) : await supabase.from("incomes").insert(record);
  return error && error.code !== "23505" ? error : null;
}

/** Tags a row with the account; returns an error or null. assign_account_if_missing (044) keeps a category a saved rule already applied; before it, tag the old way. */
async function tagAccount(supabase: Client, { row, id }: { row: ImportableStatementRow; id: string }, accountId: string) {
  let tagged = await supabase.rpc("assign_account_if_missing", { p_direction: row.direction, p_id: id, p_account_id: accountId });
  if (tagged.error && (tagged.error.code === "PGRST202" || tagged.error.code === "42883")) {
    tagged = await supabase.rpc("save_transaction_analysis", { p_direction: row.direction, p_id: id, p_category: null, p_account_id: accountId, p_balance_treatment: null });
  }
  return tagged.error;
}
