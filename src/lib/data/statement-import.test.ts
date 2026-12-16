import { beforeEach, describe, expect, it, vi } from "vitest";
import { failure, reply } from "./api-mock";
import { importStatementRows, statementRowId, type ImportableStatementRow } from "./statement-import";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api-client")>()), api: { statements: { import: { $post: post } } } }));
const fingerprint = "a".repeat(64);
const example: ImportableStatementRow = { key: "1:5", page: 1, date: "2026-09-01", description: "Synthetic transfer", amount: 100, direction: "expense", balance: 900, category: "อื่น ๆ", rawText: "01/09/2026 Synthetic transfer 100.00 900.00" };
beforeEach(() => { post.mockReset(); post.mockImplementation(async ({ json }: { json: { rows: { key: string }[] } }) => reply(200, { results: json.rows.map(r => ({ key: r.key, outcome: "saved" })) })); });

describe("statement import", () => {
  it("uses stable row IDs per user/file/row, independent of classification", async () => {
    const id = await statementRowId("a", fingerprint, "1:5");
    expect(await statementRowId("a", fingerprint, "1:5")).toBe(id);
    expect(await statementRowId("b", fingerprint, "1:5")).not.toBe(id);
    expect(await statementRowId("a", fingerprint, "1:6")).not.toBe(id);
    expect(id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-5[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  });

  it("validates all rows before sending anything", async () => {
    await expect(importStatementRows(fingerprint, [{ ...example, date: "2026-02-31" }], vi.fn())).rejects.toThrow("วันที่");
    await expect(importStatementRows(fingerprint, [example, { ...example, key: "1:6", direction: "unknown" }], vi.fn())).rejects.toThrow("เงินเข้า");
    expect(post).not.toHaveBeenCalled();
  });

  it("sends the whole statement in one request and reports each row", async () => {
    post.mockResolvedValue(reply(200, { results: [{ key: "1:5", outcome: "saved" }, { key: "1:6", outcome: "duplicate" }] }));
    const saved = vi.fn(), progress = vi.fn();
    await importStatementRows(fingerprint, [example, { ...example, key: "1:6" }], saved, "acc-1", "SCB", progress);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0].json).toMatchObject({ fingerprint, bank: "SCB", accountId: "acc-1", rows: [{ key: "1:5", rawText: example.rawText }, { key: "1:6" }] });
    expect(saved).toHaveBeenCalledWith("1:5", "saved");
    expect(saved).toHaveBeenCalledWith("1:6", "duplicate");
    expect(progress).toHaveBeenLastCalledWith(2, 2);
  });

  it("sends 120 rows as one request, not one per row", async () => {
    const many = Array.from({ length: 120 }, (_, i) => ({ ...example, key: `1:${i + 5}` }));
    const saved = vi.fn();
    await importStatementRows(fingerprint, many, saved);
    expect(post).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledTimes(120);
  });

  it("explains failures, and reports nothing saved", async () => {
    const saved = vi.fn();
    post.mockResolvedValueOnce(failure(401, "UNAUTHORIZED", "x"));
    await expect(importStatementRows(fingerprint, [example], saved)).rejects.toThrow("เข้าสู่ระบบ");
    post.mockResolvedValueOnce(failure(503, "MIGRATION_MISSING", "no column", "42703"));
    await expect(importStatementRows(fingerprint, [example], saved)).rejects.toThrow("อัปเดตฐานข้อมูล");
    post.mockResolvedValueOnce(failure(500, "INTERNAL", "boom"));
    await expect(importStatementRows(fingerprint, [example], saved)).rejects.toThrow("ยังไม่มีรายการใดถูกบันทึก");
    expect(saved).not.toHaveBeenCalled();
  });
});
