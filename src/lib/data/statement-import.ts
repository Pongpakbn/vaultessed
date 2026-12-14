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
  for (const [index, row] of rows.entries()) {
    const id = await statementRowId(ctx.user.id, fingerprint, row.key, bank);
    // Check both tables so changing a classification cannot reimport an existing row.
    const existing = await Promise.all(["expenses", "incomes"].map(table => ctx.supabase.from(table).select("id").eq("id", id).eq("user_id", ctx.user.id).maybeSingle()));
    if (existing.some(r => r.error)) throw new Error("ตรวจสอบรายการซ้ำไม่สำเร็จ กรุณาลองใหม่ รายการที่บันทึกแล้วจะไม่ถูกเพิ่มซ้ำ");
    if (existing.some(r => r.data)) {
      onSaved(row.key, "duplicate");
      // An earlier import may have saved this row but failed to tag it. Fill the account in, never override one.
      if (accountId) await ctx.supabase.rpc("assign_account_if_missing", { p_direction: row.direction, p_id: id, p_account_id: accountId });
      onProgress?.(index + 1, rows.length);
      continue;
    }
    const note = `${BANKS[bank].label} Statement · ${row.description}`.slice(0, MAX_NOTE_LENGTH);
    const common = { id, user_id: ctx.user.id, amount: row.amount, source: BANKS[bank].source, note,
      statement_origin: {
        version: 1, bank, fingerprint, row_key: row.key, page: row.page,
        date: row.date, description: row.description, amount: row.amount,
        direction: row.direction, balance: row.balance, raw_text: row.rawText,
        ...(row.occurredAt ? { occurred_at: row.occurredAt } : {}),
      },
    };
    const result = row.direction === "expense"
      ? await ctx.supabase.from("expenses").insert({ ...common, expense_date: row.date, merchant_name: row.description.slice(0, MAX_MERCHANT_LENGTH), category: row.category, status: "confirmed", payment_method: null })
      : await ctx.supabase.from("incomes").insert({ ...common, income_date: row.date, income_type: row.category });
    if (result.error && result.error.code !== "23505") {
      if (["PGRST204", "42703", "23514"].includes(result.error.code)) throw new Error("บันทึกข้อมูลต้นฉบับ Statement ไม่สำเร็จ กรุณาตรวจสอบว่าอัปเดตฐานข้อมูลสำหรับ Statement แล้ว");
      throw new Error("บันทึกไม่สำเร็จ กรุณาลองใหม่ รายการที่บันทึกสำเร็จแล้วจะไม่ถูกเพิ่มซ้ำ");
    }
    onSaved(row.key, result.error ? "duplicate" : "saved");
    if (accountId && !result.error) {
      // assign_account_if_missing (044) keeps a category a saved rule already applied; before it, tag the old way.
      let tagged = await ctx.supabase.rpc("assign_account_if_missing", { p_direction: row.direction, p_id: id, p_account_id: accountId });
      if (tagged.error && (tagged.error.code === "PGRST202" || tagged.error.code === "42883")) {
        tagged = await ctx.supabase.rpc("save_transaction_analysis", { p_direction: row.direction, p_id: id, p_category: null, p_account_id: accountId, p_balance_treatment: null });
      }
      if (tagged.error) throw new Error("บันทึกรายการแล้ว แต่ระบุบัญชีไม่สำเร็จ รายการที่เหลือยังไม่ถูกบันทึก ระบุบัญชีเองได้ที่ปุ่มจัดหมวด/เชื่อมของรายการ แล้วลองบันทึกต่อ");
    }
    onProgress?.(index + 1, rows.length);
  }
}
