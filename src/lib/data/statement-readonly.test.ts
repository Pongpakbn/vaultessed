import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateExpense } from "./expenses";
import { updateIncome } from "./incomes";
import { isStatementRecord } from "@/lib/statement-record";

const mock = vi.hoisted(() => ({ context: vi.fn(), mutate: vi.fn(), record: { source: "import_scb", id: "aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaaa", note: "SCB Statement · Test" } }));
vi.mock("./auth-context", () => ({ resolveAuthContext: mock.context }));
beforeEach(() => {
  vi.clearAllMocks();
  mock.record.source = "import_scb";
  const response = () => ({ data: { ...mock.record, amount: 100 }, error: null });
  const filter = () => ({ eq: () => ({ eq: () => ({ single: async () => response() }) }) });
  mock.context.mockResolvedValue({ ok: true, user: { id: "owner" }, supabase: { from: () => ({ select: filter, update: (payload: unknown) => { mock.mutate(payload); return { ...filter(), select: () => ({ single: async () => response() }) }; } }) } });
});

describe("statement update boundary", () => {
  it.each(["import_scb", "web"])("blocks direct data-layer edits for %s statement rows", async source => {
    mock.record.source = source;
    await expect(updateExpense(mock.record.id, { amount: 200 })).rejects.toThrow("แก้ไขไม่ได้");
    await expect(updateIncome(mock.record.id, { amount: 200 })).rejects.toThrow("แก้ไขไม่ได้");
    expect(mock.mutate).not.toHaveBeenCalled();
  });

  it("does not classify a normal manually entered note as a statement", () => {
    expect(isStatementRecord({ source: "web", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", note: "SCB Statement · Test" })).toBe(false);
  });
});
