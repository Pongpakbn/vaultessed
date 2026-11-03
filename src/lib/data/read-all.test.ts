import { describe, expect, it } from "vitest";
import { readAllRows } from "./read-all";

describe("complete paged reads", () => {
  it.each([1000, 100])("reads beyond 1000 rows even when the server cap is %i", async cap => {
    const source = Array.from({ length: 1205 }, (_, id) => ({ id: String(id) }));
    const result = await readAllRows<{ id: string }>((from, to) => Promise.resolve({ data: source.slice(from, Math.min(to + 1, from + cap)), error: null }));
    expect(result).toEqual(source);
  });
  it("rejects the entire read on a later-page failure, rather than returning a partial total", async () => {
    await expect(readAllRows(from => Promise.resolve(from ? { data: null, error: new Error("page failed") } : { data: [{ id: "1" }], error: null }))).rejects.toThrow("page failed");
  });
  it("detects repeated records instead of entering an endless read", async () => {
    await expect(readAllRows(() => Promise.resolve({ data: [{ id: "1" }], error: null }))).rejects.toThrow("ข้อมูลเปลี่ยน");
  });
});
