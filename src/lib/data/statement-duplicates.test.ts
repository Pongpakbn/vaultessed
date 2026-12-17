import { SERVER_ERROR_MESSAGE } from "@/domain/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { failure, reply } from "./api-mock";
import { findStatementDuplicates } from "./statement-duplicates";
import type { ImportableStatementRow } from "./statement-import";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api-client")>()), api: { statements: { duplicates: { $post: post } } } }));
const row: ImportableStatementRow = { key: "1:5", page: 1, date: "2026-09-01", description: "Synthetic", amount: 100, direction: "expense", balance: 900, category: "อื่น ๆ", rawText: "raw" };
beforeEach(() => { post.mockReset(); });

// The matching rules run in the API: see server/__tests__/transactions.test.ts.
describe("statement duplicate warnings", () => {
  it("sends only what matching needs, never the raw text", async () => {
    post.mockResolvedValue(reply(200, { "1:5": [{ id: "x", date: "2026-09-01", amount: 100, description: "d", source: "web" }] }));
    expect(await findStatementDuplicates("a".repeat(64), [row])).toHaveProperty("1:5");
    expect(post).toHaveBeenCalledWith({ json: { fingerprint: "a".repeat(64), bank: "SCB", rows: [{ key: "1:5", date: "2026-09-01", amount: 100, direction: "expense" }] } });
  });
  it("makes no request for an empty selection", async () => {
    expect(await findStatementDuplicates("a".repeat(64), [])).toEqual({});
    expect(post).not.toHaveBeenCalled();
  });
  it("fails closed on errors and a missing session", async () => {
    post.mockResolvedValue(failure(500, "INTERNAL", "offline"));
    await expect(findStatementDuplicates("a".repeat(64), [row])).rejects.toThrow(SERVER_ERROR_MESSAGE);
    post.mockResolvedValue(failure(401, "UNAUTHORIZED", "x"));
    await expect(findStatementDuplicates("a".repeat(64), [row])).rejects.toThrow("เข้าสู่ระบบ");
  });
});
