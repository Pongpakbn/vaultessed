import { beforeEach, describe, expect, it, vi } from "vitest";
import { findStatementDuplicates } from "./statement-duplicates";
import { statementRowId, type ImportableStatementRow } from "./statement-import";

const mocks = vi.hoisted(() => ({ resolve: vi.fn(), page: vi.fn(), owner: vi.fn() }));
vi.mock("./auth-context", () => ({ resolveAuthContext: mocks.resolve }));
const fingerprint = "a".repeat(64);
const row: ImportableStatementRow = { key: "1:1", page: 1, date: "2026-09-01", amount: 100, direction: "expense", description: "กาแฟ", balance: 900, rawText: "กาแฟ 100", category: "อื่น ๆ" };
const existing = { id: "web-entry", expense_date: row.date, amount: "100.00", merchant_name: "กาแฟ", source: "web", status: "confirmed" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.page.mockResolvedValue({ data: [], error: null });
  mocks.resolve.mockResolvedValue({ ok: true, user: { id: "owner" }, supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: (column: string, value: string) => { mocks.owner(column, value); return query; },
        gte: () => query, lte: () => query, order: () => query,
        range: (from: number, to: number) => mocks.page(table, from, to),
      };
      return query;
    },
  } });
});

describe("statement cross-channel duplicate warnings", () => {
  it("warns for equal date/direction/satang across sources without deciding to delete or merge", async () => {
    mocks.page.mockResolvedValueOnce({ data: [existing, { ...existing, id: "slip-entry", source: "chat_receipt" }], error: null });
    const found = await findStatementDuplicates(fingerprint, [row]);
    expect(found[row.key].map(item => item.id)).toEqual(["web-entry", "slip-entry"]);
    expect(found[row.key][0]).toMatchObject({ description: "กาแฟ", amount: 100, date: row.date });
    expect(mocks.owner).toHaveBeenCalledWith("user_id", "owner");
  });

  it("does not confuse different amounts, dates, directions or cancelled entries", async () => {
    mocks.page.mockResolvedValueOnce({ data: [
      { ...existing, amount: 100.01 }, { ...existing, id: "other-day", expense_date: "2026-09-02" },
      { ...existing, id: "cancelled", status: "cancelled" },
    ], error: null });
    expect(await findStatementDuplicates(fingerprint, [row])).toEqual({});
    expect(mocks.page.mock.calls.every(call => call[0] === "expenses")).toBe(true);
  });

  it("includes pending slips and another PDF but leaves exact PDF retries to the importer", async () => {
    mocks.page.mockResolvedValueOnce({ data: [{ ...existing, status: "pending" }, { ...existing, id: "other-pdf", source: "import_scb" }], error: null });
    expect((await findStatementDuplicates(fingerprint, [row]))[row.key]).toHaveLength(2);
    mocks.page.mockResolvedValueOnce({ data: [existing, { ...existing, id: await statementRowId("owner", fingerprint, row.key) }], error: null });
    expect(await findStatementDuplicates(fingerprint, [row])).toEqual({});
  });

  it("reads income separately and checks all pages even below the API page cap", async () => {
    mocks.page.mockResolvedValueOnce({ data: [{ ...existing, id: "different", amount: 10 }], error: null })
      .mockResolvedValueOnce({ data: [existing], error: null });
    expect((await findStatementDuplicates(fingerprint, [row]))[row.key]).toHaveLength(1);
    expect(mocks.page).toHaveBeenCalledWith("expenses", 1, 500);
    mocks.page.mockResolvedValueOnce({ data: [{ id: "salary", income_date: row.date, amount: 100, income_type: "เงินเดือน", source: "web" }], error: null });
    expect((await findStatementDuplicates(fingerprint, [{ ...row, direction: "income" }]))[row.key][0].description).toBe("เงินเดือน");
  });

  it("fails closed on read errors or missing authentication", async () => {
    mocks.page.mockResolvedValueOnce({ data: [existing], error: null }).mockResolvedValueOnce({ data: null, error: new Error("offline") });
    await expect(findStatementDuplicates(fingerprint, [row])).rejects.toThrow("offline");
    mocks.resolve.mockResolvedValue({ ok: false });
    await expect(findStatementDuplicates(fingerprint, [row])).rejects.toThrow("เข้าสู่ระบบ");
  });
});
