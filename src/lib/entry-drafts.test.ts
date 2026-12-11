import { describe, expect, it, vi } from "vitest";
import { createEntryDraftStore, type EntryFields } from "./entry-drafts";

const create = () => createEntryDraftStore(() => "2026-11-07");

describe("quick-entry drafts", () => {
  it("keeps complete expense and income drafts separate when switching views", () => {
    const store = create();
    const initial = store.getSnapshot();
    const expense = { amount: "55.50", description: "กาแฟ", category: "อาหาร", date: "2026-11-06", time: "09:30", payment: "เงินสด", note: "นัดทีม", account: "" };
    store.update("expense", expense);
    store.select("income");
    store.update("income", { amount: "2000", description: "งานพิเศษ", category: "ฟรีแลนซ์" });
    store.select("expense");
    expect(store.getSnapshot().drafts.expense.fields).toEqual(expense);
    expect(store.getSnapshot().drafts.income.fields.amount).toBe("2000");
    expect(initial.drafts.expense.fields.amount).toBe("");
  });

  it("does not share a draft with another account, mode, or provider instance", () => {
    const first = create();
    const other = create();
    first.update("expense", { amount: "100", description: "ส่วนตัว" });
    expect(other.getSnapshot().drafts.expense.fields.description).toBe("");
    expect(first.getServerSnapshot().drafts.expense.fields.amount).toBe("");
  });

  it("retains input and offers retry when writing fails", async () => {
    const store = create();
    store.update("expense", { amount: "55", note: "ห้ามหาย" });
    const write = vi.fn().mockRejectedValueOnce(new Error("เชื่อมต่อไม่สำเร็จ")).mockResolvedValueOnce(undefined);
    expect(await store.save("expense", write, "บันทึกแล้ว")).toBe(false);
    expect(store.getSnapshot().revision).toBe(0);
    expect(store.getSnapshot().lastSaved).toBeNull();
    expect(store.getSnapshot().drafts.expense).toMatchObject({ fields: { amount: "55", note: "ห้ามหาย" }, status: "error", error: "เชื่อมต่อไม่สำเร็จ" });
    expect(await store.save("expense", write, "บันทึกแล้ว")).toBe(true);
    expect(store.getSnapshot().revision).toBe(1);
    expect(store.getSnapshot().lastSaved).toEqual({ kind: "expense", amount: 55 });
    expect(store.getSnapshot().drafts.expense).toMatchObject({ fields: { amount: "", note: "" }, status: "saved", error: "", success: "บันทึกแล้ว" });
  });

  it("rejects duplicate writes while pending even after a consumer leaves and returns", async () => {
    const store = create();
    store.update("expense", { amount: "55" });
    store.update("income", { amount: "500" });
    let complete!: () => void;
    const write = vi.fn<(fields: Readonly<EntryFields>) => Promise<void>>(() => new Promise<void>(resolve => { complete = resolve; }));
    const unsubscribe = store.subscribe(vi.fn());
    const saving = store.save("expense", write, "สำเร็จ");
    unsubscribe();
    expect(store.getSnapshot().drafts.expense.status).toBe("saving");
    store.discard("expense");
    store.update("expense", { amount: "999" });
    expect(await store.save("expense", write, "ซ้ำ")).toBe(false);
    expect(await store.save("income", write, "ซ้ำอีกประเภท")).toBe(false);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0]).toMatchObject({ amount: "55" });
    complete();
    expect(await saving).toBe(true);
    expect(store.getSnapshot().revision).toBe(1);
    expect(store.getSnapshot().drafts.expense.fields.amount).toBe("");
    expect(store.getSnapshot().drafts.income.fields.amount).toBe("500");
  });

  it("discards only the chosen draft", () => {
    const store = create();
    store.update("expense", { amount: "55" });
    store.update("income", { amount: "500" });
    store.discard("expense");
    expect(store.getSnapshot().drafts.expense.fields.amount).toBe("");
    expect(store.getSnapshot().drafts.income.fields.amount).toBe("500");
  });
});
