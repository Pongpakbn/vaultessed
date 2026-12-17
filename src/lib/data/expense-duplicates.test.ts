import { SERVER_ERROR_MESSAGE } from "@/domain/errors";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { failure, reply } from "./api-mock";
import { findExpenseDuplicates } from "./expense-duplicates";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api-client")>()), api: { expenses: { duplicates: { $get: get } } } }));
beforeEach(() => { get.mockReset(); });

// Matching (same owner, date and amount, not cancelled, not the edited row) runs in the API: see server/__tests__/transactions.test.ts.
describe("expense duplicate review", () => {
  it("asks the API with the date, amount and the row being edited", async () => {
    get.mockResolvedValue(reply(200, [{ id: "existing", amount: 42 }]));
    const matches = await findExpenseDuplicates({ amount: 42, expenseDate: "2026-11-07" }, "self");
    expect(matches.map(row => row.id)).toEqual(["existing"]);
    expect(get).toHaveBeenCalledWith({ query: { amount: "42", date: "2026-11-07", excludeId: "self" } });
  });
  it("does not present a failure as a completed duplicate check", async () => {
    get.mockResolvedValue(failure(500, "INTERNAL", "offline"));
    await expect(findExpenseDuplicates({ amount: 42, expenseDate: "2026-11-07" })).rejects.toThrow(SERVER_ERROR_MESSAGE);
  });
  it("rejects invalid input without a request, and maps a missing session", async () => {
    await expect(findExpenseDuplicates({ amount: NaN, expenseDate: "2026-11-07" })).rejects.toThrow();
    expect(get).not.toHaveBeenCalled();
    get.mockResolvedValue(failure(401, "UNAUTHORIZED", "x"));
    await expect(findExpenseDuplicates({ amount: 42, expenseDate: "2026-11-07" })).rejects.toThrow("เข้าสู่ระบบ");
  });
});
