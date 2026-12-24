import { SERVER_ERROR_MESSAGE } from "@/domain/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { failure, reply } from "./api-mock";
import { findStatementDuplicates, isCashMatch, isFromSameFile, isPossibleDuplicate, unseenDuplicateKeys, type DuplicateCandidate } from "./statement-duplicates";
import type { ImportableStatementRow } from "./statement-import";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api-client")>()), api: { statements: { duplicates: { $post: post } } } }));
const row: ImportableStatementRow = { key: "1:5", page: 1, date: "2026-09-01", description: "Synthetic", amount: 100, direction: "expense", balance: 900, category: "อื่น ๆ", rawText: "raw" };
beforeEach(() => { post.mockReset(); });

// The matching rules run in the API: see server/__tests__/transactions.test.ts.
describe("statement duplicate warnings", () => {
  it("sends only what matching needs, never the raw text", async () => {
    post.mockResolvedValue(reply(200, { "1:5": [{ id: "x", date: "2026-09-01", amount: 100, description: "d", source: "web", sameFile: false, cash: false, pending: false }] }));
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
    await expect(findStatementDuplicates("a".repeat(64), [row])).rejects.toThrow("sign in");
  });
});

describe("what a match means for the review", () => {
  const match = (id: string, sameFile = false, cash = false): DuplicateCandidate => ({ id, date: "2026-09-01", amount: 25, description: "Ride", source: "web", sameFile, cash, pending: false });

  it("skips only the rows this file saved; a look-alike stays for the user to decide", () => {
    expect([isFromSameFile([match("a", true)]), isPossibleDuplicate([match("a", true)])]).toEqual([true, false]);
    expect([isFromSameFile([match("a")]), isPossibleDuplicate([match("a")])]).toEqual([false, true]);
    expect([isFromSameFile(undefined), isPossibleDuplicate(undefined)]).toEqual([false, false]);
  });

  it("keeps a row selected when it only matches a cash entry", () => {
    const cash = [match("a", false, true)];
    expect([isCashMatch(cash), isPossibleDuplicate(cash), isFromSameFile(cash)]).toEqual([true, false, false]);
    expect([isCashMatch([match("a")]), isCashMatch(undefined)]).toEqual([false, false]);
    expect(unseenDuplicateKeys(["1:1"], {}, { "1:1": cash })).toEqual([]);
  });

  it("lets a match the user saw and kept through, and stops on one that is new since the review", () => {
    const shown = { "1:1": [match("a")] };
    expect(unseenDuplicateKeys(["1:1", "1:2"], shown, shown)).toEqual([]);
    expect(unseenDuplicateKeys(["1:1", "1:2"], shown, { ...shown, "1:2": [match("b")] })).toEqual(["1:2"]);
    expect(unseenDuplicateKeys(["1:1"], shown, { "1:1": [match("c")] })).toEqual(["1:1"]);
    // The same file saved from another tab.
    expect(unseenDuplicateKeys(["1:1"], shown, { "1:1": [match("own", true)] })).toEqual(["1:1"]);
    // A match on a row that is not being saved does not stop the others.
    expect(unseenDuplicateKeys(["1:1"], shown, { ...shown, "1:2": [match("b")] })).toEqual([]);
  });
});
