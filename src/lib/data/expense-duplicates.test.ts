import { beforeEach, describe, expect, it, vi } from "vitest";
import { findExpenseDuplicates } from "./expense-duplicates";

const mock = vi.hoisted(() => ({ resolve: vi.fn(), page: vi.fn(), eq: vi.fn(), neq: vi.fn() }));
vi.mock("./auth-context", () => ({ resolveAuthContext: mock.resolve }));
const entry = { id: "existing", user_id: "owner", expense_date: "2026-11-07", amount: "42.00", merchant_name: "กาแฟ", category: "อาหาร", status: "confirmed", source: "web", payment_method: null, note: null, created_at: "2026-11-07T01:00:00Z", updated_at: "2026-11-07T01:00:00Z" };
beforeEach(() => {
  vi.clearAllMocks();
  mock.page.mockResolvedValue({ data: [], error: null });
  mock.resolve.mockResolvedValue({ ok: true, user: { id: "owner" }, supabase: { from: (table: string) => {
    expect(table).toBe("expenses");
    const query = { select: () => query, eq: (...args: unknown[]) => { mock.eq(...args); return query; }, neq: (...args: unknown[]) => { mock.neq(...args); return query; }, order: () => query, range: mock.page };
    return query;
  } } });
});
describe("expense duplicate review", () => {
  it("checks the signed-in owner, date and amount, excludes cancelled entries and the edited item itself", async () => {
    mock.page.mockResolvedValueOnce({ data: [entry, { ...entry, id: "self", status: "pending" }], error: null });
    const matches = await findExpenseDuplicates({ amount: 42, expenseDate: "2026-11-07" }, "self");
    expect(matches.map(row => row.id)).toEqual(["existing"]);
    expect(matches[0].amount).toBe(42);
    expect(mock.eq).toHaveBeenCalledWith("user_id", "owner");
    expect(mock.eq).toHaveBeenCalledWith("expense_date", "2026-11-07");
    expect(mock.eq).toHaveBeenCalledWith("amount", 42);
    expect(mock.neq).toHaveBeenCalledWith("status", "cancelled");
  });
  it("does not present partial results as a completed duplicate check", async () => {
    mock.page.mockResolvedValueOnce({ data: [entry], error: null }).mockResolvedValueOnce({ data: null, error: new Error("offline") });
    await expect(findExpenseDuplicates({ amount: 42, expenseDate: "2026-11-07" })).rejects.toThrow("offline");
  });
  it("rejects invalid input and missing authentication without a database read", async () => {
    await expect(findExpenseDuplicates({ amount: NaN, expenseDate: "2026-11-07" })).rejects.toThrow();
    mock.resolve.mockResolvedValue({ ok: false });
    await expect(findExpenseDuplicates({ amount: 42, expenseDate: "2026-11-07" })).rejects.toThrow("เข้าสู่ระบบ");
    expect(mock.page).not.toHaveBeenCalled();
  });
});
