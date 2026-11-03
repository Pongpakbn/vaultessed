import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateActualBalance, updateFinancialPreferences } from "./financial-settings";

const mock = vi.hoisted(() => ({ resolve: vi.fn(), update: vi.fn() }));
vi.mock("./auth-context", () => ({ resolveAuthContext: mock.resolve }));
beforeEach(() => {
  vi.clearAllMocks();
  mock.resolve.mockResolvedValue({ ok: true, user: { id: "owner" }, supabase: { from: () => ({ update: (payload: unknown) => {
    mock.update(payload); return { eq: () => ({ select: () => ({ single: async () => ({ data: { id: "s", user_id: "owner", current_balance: 2000, balance_as_of: "2026-10-01T00:00:00Z", safety_buffer: 500, planned_savings: 0, next_income_date: null, next_income_amount: null }, error: null }) }) }) };
  } }) } });
});
describe("independent financial settings writes", () => {
  it("updating preferences never sends the old balance or changes its timestamp", async () => {
    await updateFinancialPreferences({ safetyBuffer: 500, plannedSavings: 0, incomeDay: 25, nextIncomeAmount: 30000 });
    expect(mock.update).toHaveBeenCalledWith({ safety_buffer: 500, planned_savings: 0, income_day: 25, next_income_date: null, next_income_amount: 30000 });
  });
  it("an explicit balance update sends no settings fields", async () => {
    await updateActualBalance(1500);
    expect(mock.update).toHaveBeenCalledWith({ current_balance: 1500, balance_as_of: expect.any(String) });
    await expect(updateActualBalance(Number.NaN)).rejects.toThrow();
    expect(mock.update).toHaveBeenCalledTimes(1);
  });
});
