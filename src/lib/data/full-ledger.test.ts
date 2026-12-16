import { beforeEach, describe, expect, it, vi } from "vitest";

import { getFullLedger } from "./full-ledger";

const mocks = vi.hoisted(() => ({ expenses: vi.fn(), incomes: vi.fn(), transfers: vi.fn() }));
vi.mock("./expenses", () => ({ getExpenses: mocks.expenses }));
vi.mock("./incomes", () => ({ getIncomes: mocks.incomes }));
vi.mock("./transaction-analysis", () => ({ getAccountTransfers: mocks.transfers }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.expenses.mockResolvedValue([]);
  mocks.incomes.mockResolvedValue([]);
  mocks.transfers.mockResolvedValue([]);
});

describe("getFullLedger", () => {
  it("shares one read between callers that start together", async () => {
    await Promise.all([getFullLedger(), getFullLedger(), getFullLedger(), getFullLedger()]);
    expect(mocks.expenses).toHaveBeenCalledTimes(1);
    expect(mocks.incomes).toHaveBeenCalledTimes(1);
  });

  it("reads again after the first read finished, so a saved entry is never hidden", async () => {
    await getFullLedger();
    await getFullLedger();
    expect(mocks.expenses).toHaveBeenCalledTimes(2);
  });

  it("does not serve a failed read to the next caller", async () => {
    mocks.expenses.mockRejectedValueOnce(new Error("down"));
    await expect(getFullLedger()).rejects.toThrow("down");
    await expect(getFullLedger()).resolves.toEqual({ expenses: [], incomes: [], transfers: [] });
  });
});
