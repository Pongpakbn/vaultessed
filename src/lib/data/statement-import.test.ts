import { beforeEach, describe, expect, it, vi } from "vitest";
import { importStatementRows, statementRowId, type ImportableStatementRow } from "./statement-import";

const mocks = vi.hoisted(() => ({ resolve: vi.fn(), insert: vi.fn(), existing: vi.fn() }));
vi.mock("./auth-context", () => ({ resolveAuthContext: mocks.resolve }));
const fingerprint = "a".repeat(64);
const example: ImportableStatementRow = { key: "1:5", page: 1, date: "2026-09-01", description: "Synthetic transfer", amount: 100, direction: "expense", balance: 900, category: "อื่น ๆ", rawText: "01/09/2026 Synthetic transfer 100.00 900.00" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.insert.mockResolvedValue({ error: null });
  mocks.existing.mockResolvedValue({ data: null, error: null });
  mocks.resolve.mockResolvedValue({ ok: true, user: { id: "owner" }, supabase: {
    from: (table: string) => ({
      insert: (data: unknown) => mocks.insert(table, data),
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: () => mocks.existing(table) }) }) }),
    }),
  } });
});

describe("statement import", () => {
  it("uses stable row IDs per user/file/row, independent of classification", async () => {
    const id = await statementRowId("a", fingerprint, "1:5");
    expect(await statementRowId("a", fingerprint, "1:5")).toBe(id);
    expect(await statementRowId("b", fingerprint, "1:5")).not.toBe(id);
    expect(await statementRowId("a", fingerprint, "1:6")).not.toBe(id);
    expect(id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-5[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  });

  it("validates all rows before writing and requires auth", async () => {
    await expect(importStatementRows(fingerprint, [{ ...example, date: "2026-02-31" }], vi.fn())).rejects.toThrow("วันที่");
    await expect(importStatementRows(fingerprint, [example, { ...example, key: "1:6", direction: "unknown" }], vi.fn())).rejects.toThrow("เงินเข้า");
    expect(mocks.insert).not.toHaveBeenCalled();
    mocks.resolve.mockResolvedValue({ ok: false });
    await expect(importStatementRows(fingerprint, [example], vi.fn())).rejects.toThrow("เข้าสู่ระบบ");
  });

  it("writes only selected transaction fields and skips a row already present in either table", async () => {
    const saved = vi.fn();
    await importStatementRows(fingerprint, [example], saved);
    expect(mocks.insert).toHaveBeenCalledWith("expenses", expect.objectContaining({ user_id: "owner", amount: 100, expense_date: "2026-09-01", status: "confirmed", source: "import_scb", note: "SCB Statement · Synthetic transfer", statement_origin: expect.objectContaining({ fingerprint, row_key: "1:5", page: 1, raw_text: example.rawText, balance: 900 }) }));
    expect(saved).toHaveBeenCalledWith("1:5", "saved");
    mocks.insert.mockClear();
    mocks.existing.mockImplementation(async (table: string) => ({ data: table === "expenses" ? { id: "existing" } : null, error: null }));
    await importStatementRows(fingerprint, [{ ...example, direction: "income" }], saved);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(saved).toHaveBeenLastCalledWith("1:5", "duplicate");
  });

  it("reports completed rows before a later failure so the UI can retry the remainder", async () => {
    mocks.insert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: "500" } });
    const saved = vi.fn();
    await expect(importStatementRows(fingerprint, [example, { ...example, key: "1:6" }], saved)).rejects.toThrow("บันทึกไม่สำเร็จ");
    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledWith("1:5", "saved");
  });
});
