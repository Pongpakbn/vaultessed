import { beforeEach, describe, expect, it, vi } from "vitest";

import { reply } from "./api-mock";
import { setAccountOpeningBalance } from "./transaction-analysis";

const put = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api-client")>()), api: { accounts: { ":id": { "opening-balance": { $put: put } } } } }));
beforeEach(() => { put.mockReset().mockResolvedValue(reply(204)); });

describe("setAccountOpeningBalance", () => {
  it.each([1.15, 19.99, 0.07, -1.15, 1234567.89])("accepts %s: a valid amount in satang is not rejected by float noise", async (balance) => {
    await setAccountOpeningBalance("a", balance, "2026-10-01");
    expect(put).toHaveBeenCalledWith({ param: { id: "a" }, json: { balance, date: "2026-10-01" } });
  });
  it.each([1.005, 0.001, 10_000_001, Number.NaN])("rejects %s before any request", async (balance) => {
    await expect(setAccountOpeningBalance("a", balance, "2026-10-01")).rejects.toThrow("The balance must be between");
    expect(put).not.toHaveBeenCalled();
  });
  it("clears the balance and the date together", async () => {
    await setAccountOpeningBalance("a", null, "2026-10-01");
    expect(put).toHaveBeenCalledWith({ param: { id: "a" }, json: { balance: null, date: null } });
  });
});
