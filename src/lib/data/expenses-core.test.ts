// Unit tests for the shared expense write path with a stubbed Supabase
// client — no network, no real database. Mirrors incomes-core.test.ts.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  assertValidExpenseInput,
  insertExpenseRow,
  isExpensesError,
  mapRow,
} from "./expenses-core";
import type { ExpenseInput } from "@/types/finance";

// ---------- Supabase stub ----------

type StubOptions = {
  /** PostgREST-style error returned by the insert. */
  error?: unknown;
};

type Captured = { inserted: Record<string, unknown>[] };

function makeSupabaseStub(
  options: StubOptions = {},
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
                data: options.error ? null : storedRowFor(payload),
                error: options.error ?? null,
              }),
            }),
          };
        },
      };
    },
  };
  return stub as unknown as SupabaseClient;
}

/** Echoes the insert payload back as a stored expenses row. */
function storedRowFor(payload: Record<string, unknown>) {
  return {
    id: "expense-id-1",
    ...payload,
    amount: String(payload.amount),
    created_at: "2026-10-02T10:00:00.000Z",
    updated_at: "2026-10-02T10:00:00.000Z",
  };
}

const VALID: ExpenseInput = {
  amount: 185,
  merchantName: "7-Eleven",
  expenseDate: "2026-10-02",
  category: "อาหาร",
  paymentMethod: null,
  source: "discord_receipt",
  status: "pending",
  note: "สร้างจากสลิป รอการยืนยัน",
  aiConfidence: 0.92,
};

// ---------- insertExpenseRow ----------

describe("insertExpenseRow", () => {
  it("inserts through the injected client and maps the stored row", async () => {
    const captured: Captured = { inserted: [] };
    const supabase = makeSupabaseStub({}, captured);

    const expense = await insertExpenseRow(supabase, "profile-uuid-1", VALID);

    expect(captured.inserted).toHaveLength(1);
    expect(captured.inserted[0]).toMatchObject({
      user_id: "profile-uuid-1",
      amount: 185,
      source: "discord_receipt",
      status: "pending",
      ai_confidence: 0.92,
    });
    expect(expense.aiConfidence).toBe(0.92);
    expect(expense.amount).toBe(185);
  });

  it("writes ai_confidence NULL when the caller has none", async () => {
    const captured: Captured = { inserted: [] };
    const supabase = makeSupabaseStub({}, captured);

    await insertExpenseRow(supabase, "profile-uuid-1", {
      ...VALID,
      source: "web",
      status: "confirmed",
      aiConfidence: undefined,
    });

    expect(captured.inserted[0].ai_confidence).toBeNull();
  });

  it("validates before touching the database", async () => {
    const captured: Captured = { inserted: [] };
    const supabase = makeSupabaseStub({}, captured);

    await expect(
      insertExpenseRow(supabase, "profile-uuid-1", { ...VALID, amount: 0 })
    ).rejects.toSatisfy((error: unknown) =>
      isExpensesError(error) && error.kind === "invalid_input"
    );
    expect(captured.inserted).toHaveLength(0);
  });

  it("wraps database errors without losing the message", async () => {
    const supabase = makeSupabaseStub({
      error: Object.assign(new Error("connection refused"), {
        code: "XX000",
      }),
    });
    await expect(
      insertExpenseRow(supabase, "profile-uuid-1", VALID)
    ).rejects.toSatisfy((error: unknown) =>
      isExpensesError(error) &&
      error.kind === "database" &&
      error.message.includes("connection refused")
    );
  });
});

// ---------- mapRow ----------

describe("mapRow", () => {
  it("maps ai_confidence from numeric strings and keeps NULL as null", () => {
    const fromString = mapRow({
      id: "e1",
      user_id: "u1",
      amount: "185.00",
      merchant_name: null,
      expense_date: "2026-10-02",
      category: "อาหาร",
      payment_method: null,
      source: "discord_receipt",
      status: "pending",
      note: null,
      ai_confidence: "0.920",
      created_at: "2026-10-02T10:00:00.000Z",
      updated_at: "2026-10-02T10:00:00.000Z",
    });
    expect(fromString.amount).toBe(185);
    expect(fromString.aiConfidence).toBe(0.92);

    const nullConfidence = mapRow({
      ...fromStringPayload(),
      ai_confidence: null,
    });
    expect(nullConfidence.aiConfidence).toBeNull();
  });
});

function fromStringPayload() {
  return {
    id: "e1",
    user_id: "u1",
    amount: 185,
    merchant_name: null,
    expense_date: "2026-10-02",
    category: "อาหาร",
    payment_method: null,
    source: "discord_receipt" as const,
    status: "pending" as const,
    note: null,
    ai_confidence: null,
    created_at: "2026-10-02T10:00:00.000Z",
    updated_at: "2026-10-02T10:00:00.000Z",
  };
}

// ---------- assertValidExpenseInput ----------

describe("assertValidExpenseInput", () => {
  it("accepts a valid payload and rejects amount breaks", () => {
    expect(() => assertValidExpenseInput(VALID)).not.toThrow();
    for (const amount of [0, -5, Number.NaN]) {
      expect(() => assertValidExpenseInput({ ...VALID, amount })).toThrowError(
        /greater than 0/
      );
    }
  });

  it("rejects amounts above the shared 10M ceiling", () => {
    // One extra digit must not silently store ฿99M (measured gap).
    expect(() =>
      assertValidExpenseInput({ ...VALID, amount: 99_999_999 })
    ).toThrowError(/สูงเกินไป/);
  });

  it("rejects more than two decimal places instead of rounding", () => {
    expect(() =>
      assertValidExpenseInput({ ...VALID, amount: 10.999 })
    ).toThrowError(/ทศนิยม/);
    expect(() =>
      assertValidExpenseInput({ ...VALID, amount: 10.99 })
    ).not.toThrow();
  });

  it("caps merchant at 100 and note at 200 characters, like the chat side", () => {
    expect(() =>
      assertValidExpenseInput({ ...VALID, merchantName: "ก".repeat(100), note: "ข".repeat(200) })
    ).not.toThrow();
    expect(() =>
      assertValidExpenseInput({ ...VALID, merchantName: "ก".repeat(101) })
    ).toThrowError(/ชื่อร้านค้ายาวเกินไป/);
    expect(() =>
      assertValidExpenseInput({ ...VALID, note: "ข".repeat(201) })
    ).toThrowError(/โน้ตยาวเกินไป/);
  });
});
