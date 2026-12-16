import { beforeEach, describe, expect, it, vi } from "vitest";
import { reply } from "./api-mock";
import { updateActualBalance, updateFinancialPreferences } from "./financial-settings";

const prefs = vi.hoisted(() => vi.fn());
const balance = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api-client")>()), api: { settings: { preferences: { $patch: prefs }, balance: { $patch: balance } } } }));
const row = { id: "s", userId: "owner", currentBalance: 2000, balanceAsOf: "2026-10-01T00:00:00Z", safetyBuffer: 500, plannedSavings: 0, incomeDay: null, nextIncomeDate: null, nextIncomeAmount: null };
beforeEach(() => { prefs.mockReset().mockResolvedValue(reply(200, row)); balance.mockReset().mockResolvedValue(reply(200, row)); });

// The server keeps the two writes apart too (server/__tests__/settings.test.ts); here we check what the client sends.
describe("independent financial settings writes", () => {
  it("updating preferences never sends the old balance or changes its timestamp", async () => {
    await updateFinancialPreferences({ safetyBuffer: 500, plannedSavings: 0, incomeDay: 25, nextIncomeAmount: 30000 });
    expect(prefs).toHaveBeenCalledWith({ json: { safetyBuffer: 500, plannedSavings: 0, incomeDay: 25, nextIncomeDate: null, nextIncomeAmount: 30000 } });
    expect(balance).not.toHaveBeenCalled();
  });
  it("an explicit balance update sends no settings fields", async () => {
    await updateActualBalance(1500);
    expect(balance).toHaveBeenCalledWith({ json: { currentBalance: 1500, balanceAsOf: expect.any(String) } });
    await expect(updateActualBalance(Number.NaN)).rejects.toThrow();
    expect(balance).toHaveBeenCalledTimes(1);
    expect(prefs).not.toHaveBeenCalled();
  });
  it("preserves the actual time the balance was checked rather than the time of saving", async () => {
    await updateActualBalance(1500, "2020-10-01T12:30:00+07:00");
    expect(balance).toHaveBeenCalledWith({ json: { currentBalance: 1500, balanceAsOf: "2020-10-01T05:30:00.000Z" } });
  });
  it("rejects future, missing, malformed and impossible balance times before writing", async () => {
    for (const time of ["", "not-a-date", "2099-01-01T00:00:00Z", "2020-02-31T12:00:00+07:00", "2020-01-01"]) {
      await expect(updateActualBalance(1500, time)).rejects.toThrow("เวลาที่ตรวจยอด");
    }
    expect(balance).not.toHaveBeenCalled();
  });
});
