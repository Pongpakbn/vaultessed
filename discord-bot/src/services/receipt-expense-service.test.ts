// Unit tests for the pending-expense creation from OCR extractions,
// with a stubbed Supabase client — no network, no real database.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  createPendingExpenseFromReceipt,
  DEFAULT_RECEIPT_CATEGORY,
  RECEIPT_NOTE,
} from "./receipt-expense-service";
import type { ReceiptExtraction } from "./receipt-ocr";

// ---------- Supabase stub ----------

type Captured = { inserted: Record<string, unknown>[] };

function makeSupabaseStub(
  captured: Captured = { inserted: [] }
): SupabaseClient {
  const stub = {
    from(table: string) {
      if (table !== "expenses") {
        throw new Error(`unexpected table: ${table}`);
      }
      return {
        insert: (payload: Record<string, unknown>) => {
          captured.inserted.push(payload);
          return {
            select: () => ({
              single: async () => ({
                data: {
                  id: "expense-id-1",
                  ...payload,
                  created_at: "2026-10-02T10:00:00.000Z",
                  updated_at: "2026-10-02T10:00:00.000Z",
                },
                error: null,
              }),
            }),
          };
        },
      };
    },
  };
  return stub as unknown as SupabaseClient;
}

/** Fixed instant — 2026-10-02 00:30 UTC is already Oct 2 in Bangkok. */
const NOW = new Date("2026-10-01T17:30:00Z");

const FULL: ReceiptExtraction = {
  amount: 185,
  merchantName: "7-Eleven",
  expenseDate: "2026-10-01",
  paymentMethod: "เงินสด",
  category: "อาหาร",
  confidence: 0.92,
};

describe("createPendingExpenseFromReceipt", () => {
  it("inserts a pending discord_receipt row through the shared core", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(captured);

    const expense = await createPendingExpenseFromReceipt(
      supabase,
      "profile-uuid-1",
      FULL,
      { now: NOW }
    );

    expect(captured.inserted).toHaveLength(1);
    expect(captured.inserted[0]).toMatchObject({
      user_id: "profile-uuid-1",
      amount: 185,
      merchant_name: "7-Eleven",
      expense_date: "2026-10-01",
      payment_method: "เงินสด",
      category: "อาหาร",
      source: "discord_receipt",
      status: "pending", // never confirmed by the bot
      note: RECEIPT_NOTE,
      ai_confidence: 0.92,
    });
    expect(expense?.status).toBe("pending");
  });

  it("inserts NOTHING when the amount is unreadable", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(captured);

    const expense = await createPendingExpenseFromReceipt(
      supabase,
      "profile-uuid-1",
      { ...FULL, amount: null },
      { now: NOW }
    );

    expect(expense).toBeNull();
    expect(captured.inserted).toHaveLength(0);
  });

  it("falls back to today (Bangkok) when the date is unreadable", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(captured);

    await createPendingExpenseFromReceipt(
      supabase,
      "profile-uuid-1",
      { ...FULL, expenseDate: null },
      { now: NOW }
    );

    expect(captured.inserted[0].expense_date).toBe("2026-10-02");
  });

  it("defaults the category to อื่น ๆ when unreadable", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(captured);

    await createPendingExpenseFromReceipt(
      supabase,
      "profile-uuid-1",
      { ...FULL, category: null },
      { now: NOW }
    );

    expect(captured.inserted[0].category).toBe(DEFAULT_RECEIPT_CATEGORY);
  });
});
