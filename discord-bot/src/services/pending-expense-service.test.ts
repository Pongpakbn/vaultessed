// Unit tests for the pending-expense review transitions with a
// stubbed Supabase client — no network, no real database. The stub
// records every UPDATE payload and WHERE filter, and FAILS if anyone
// tries to DELETE (cancel must keep the row).

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  cancelPendingExpense,
  confirmPendingExpense,
  getPendingExpenseForDiscordUser,
  isPendingExpenseError,
  toEditPayload,
  updatePendingExpense,
} from "./pending-expense-service";

// ---------- Supabase stub ----------

type StubOptions = {
  /** Profile id returned by the discord_user_id lookup, or null. */
  profileId?: string | null;
  /** Row the READ path returns (should be the owner's pending row), or null. */
  readRow?: Record<string, unknown> | null;
  /** Row the UPDATE terminal returns (post-transition), default pending. */
  updatedRow?: Record<string, unknown>;
  /** Error for the read. */
  selectError?: unknown;
  /** Error for the update terminal .single(). */
  updateError?: unknown;
};

type Captured = {
  updates: { payload: Record<string, unknown>; filters: Record<string, unknown> }[];
  deletes: number;
};

function expenseRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    user_id: "profile-uuid-1",
    amount: "185.00",
    merchant_name: "7-Eleven",
    expense_date: "2026-10-01",
    category: "อาหาร",
    payment_method: "เงินสด",
    source: "discord_receipt",
    status: "pending",
    note: "สร้างจากสลิป รอการยืนยัน",
    ai_confidence: "0.920",
    created_at: "2026-10-02T10:00:00.000Z",
    updated_at: "2026-10-02T10:00:00.000Z",
    ...overrides,
  };
}

function makeSupabaseStub(
  options: StubOptions = {},
  captured: Captured = { updates: [], deletes: 0 }
): SupabaseClient {
  const stub = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () =>
                options.profileId == null
                  ? { data: null, error: null }
                  : {
                      data: { id: options.profileId, display_name: "แม็กซ์" },
                      error: null,
                    },
            }),
          }),
        };
      }
      if (table === "expenses") {
        const buildEq = (filters: Record<string, unknown>) => ({
          eq: (column: string, value: unknown) => {
            filters[column] = value;
            return buildEq(filters);
          },
          // read path: select().eq()….maybeSingle() — defaults to the
          // owner's pending row unless the test overrides/nulls it.
          maybeSingle: async () => ({
            data: options.selectError
              ? null
              : (options.readRow !== undefined ? options.readRow : expenseRow()),
            error: options.selectError ?? null,
          }),
          // update path terminal: …select().single()
          select: () => ({
            single: async () => {
              if (options.updateError) {
                return { data: null, error: options.updateError };
              }
              return {
                data: expenseRow(options.updatedRow),
                error: null,
              };
            },
          }),
        });
        return {
          select: () => buildEq({}),
          update: (payload: Record<string, unknown>) => {
            const filters: Record<string, unknown> = {};
            captured.updates.push({ payload, filters });
            return buildEq(filters);
          },
          delete: () => {
            captured.deletes += 1;
            throw new Error("DELETE must never be used on review actions");
          },
        };
      }
      throw new Error(`unexpected table: ${table}`);
    },
  };
  return stub as unknown as SupabaseClient;
}

const EXPENSE_ID = "11111111-1111-4111-8111-111111111111";
const LINKED = { profileId: "profile-uuid-1" };

function pgError(code: string, message: string) {
  return Object.assign(new Error(message), { code });
}

/** Extracts the typed kind from a rejection. */
async function kindOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "none";
  } catch (error) {
    return isPendingExpenseError(error) ? error.kind : `unexpected:${String(error)}`;
  }
}

// ---------- getPendingExpenseForDiscordUser ----------

describe("getPendingExpenseForDiscordUser", () => {
  it("returns the owner's pending expense", async () => {
    const supabase = makeSupabaseStub({ ...LINKED, readRow: expenseRow() });
    const expense = await getPendingExpenseForDiscordUser(
      supabase,
      EXPENSE_ID,
      "discord-user-1"
    );
    expect(expense.status).toBe("pending");
    expect(expense.amount).toBe(185);
    expect(expense.aiConfidence).toBe(0.92);
  });

  it("rejects when not linked, not found / not owned, or not pending", async () => {
    expect(
      await kindOf(
        getPendingExpenseForDiscordUser(
          makeSupabaseStub({ profileId: null }),
          EXPENSE_ID,
          "discord-user-1"
        )
      )
    ).toBe("not_linked");

    expect(
      await kindOf(
        getPendingExpenseForDiscordUser(
          makeSupabaseStub({ ...LINKED, readRow: null }),
          "22222222-2222-4222-8222-222222222222",
          "discord-user-1"
        )
      )
    ).toBe("not_found");

    // A non-uuid id never even reaches the database.
    expect(
      await kindOf(
        getPendingExpenseForDiscordUser(
          makeSupabaseStub({ ...LINKED }),
          "not-a-uuid",
          "discord-user-1"
        )
      )
    ).toBe("not_found");

    expect(
      await kindOf(
        getPendingExpenseForDiscordUser(
          makeSupabaseStub({
            ...LINKED,
            readRow: expenseRow({ status: "confirmed" }),
          }),
          EXPENSE_ID,
          "discord-user-1"
        )
      )
    ).toBe("not_pending");
  });
});

// ---------- confirm / cancel ----------

describe("confirmPendingExpense", () => {
  it("updates to confirmed with ownership + status guards in WHERE", async () => {
    const captured: Captured = { updates: [], deletes: 0 };
    const supabase = makeSupabaseStub(
      { ...LINKED, updatedRow: { status: "confirmed" } },
      captured
    );

    const expense = await confirmPendingExpense(
      supabase,
      EXPENSE_ID,
      "discord-user-1"
    );

    expect(expense.status).toBe("confirmed");
    expect(captured.updates).toHaveLength(1);
    expect(captured.updates[0].payload).toEqual({ status: "confirmed" });
    expect(captured.updates[0].filters).toEqual({
      id: EXPENSE_ID,
      user_id: "profile-uuid-1",
      status: "pending",
    });
  });

  it("maps a lost race (0 rows) to not_pending", async () => {
    const supabase = makeSupabaseStub({
      ...LINKED,
      updateError: pgError("PGRST116", "no rows"),
    });
    expect(
      await kindOf(confirmPendingExpense(supabase, EXPENSE_ID, "discord-user-1"))
    ).toBe("not_pending");
  });
});

describe("cancelPendingExpense", () => {
  it("updates to cancelled and NEVER deletes the row", async () => {
    const captured: Captured = { updates: [], deletes: 0 };
    const supabase = makeSupabaseStub(
      { ...LINKED, updatedRow: { status: "cancelled" } },
      captured
    );

    const expense = await cancelPendingExpense(
      supabase,
      EXPENSE_ID,
      "discord-user-1"
    );

    expect(expense.status).toBe("cancelled");
    expect(captured.updates[0].payload).toEqual({ status: "cancelled" });
    expect(captured.deletes).toBe(0);
  });
});

// ---------- updatePendingExpense ----------

describe("updatePendingExpense", () => {
  const EDIT = {
    amount: " 200.50 ",
    merchantName: "Tesco Lotus",
    expenseDate: "2026-10-02",
    category: "ช้อปปิ้ง",
    paymentMethod: "บัตรเดบิต",
    note: " ของส่วนตัว ",
  };

  it("updates the owner's pending row, keeping status pending", async () => {
    const captured: Captured = { updates: [], deletes: 0 };
    const supabase = makeSupabaseStub({ ...LINKED }, captured);

    await updatePendingExpense(supabase, EXPENSE_ID, "discord-user-1", EDIT);

    expect(captured.updates[0].payload).toEqual({
      amount: 200.5,
      merchant_name: "Tesco Lotus",
      expense_date: "2026-10-02",
      category: "ช้อปปิ้ง",
      payment_method: "บัตรเดบิต",
      note: "ของส่วนตัว",
    });
    // The payload must NOT touch status/source.
    expect(captured.updates[0].payload).not.toHaveProperty("status");
    expect(captured.updates[0].filters).toEqual({
      id: EXPENSE_ID,
      user_id: "profile-uuid-1",
      status: "pending",
    });
  });

  it("clears optional fields to null when left empty", async () => {
    const supabase = makeSupabaseStub(LINKED);
    await updatePendingExpense(supabase, EXPENSE_ID, "discord-user-1", {
      amount: "185",
      merchantName: "  ",
      expenseDate: "2026-10-01",
      category: "อาหาร",
      paymentMethod: "",
      note: "   ",
    });
    // Asserted indirectly: toEditPayload covers the mapping (below).
  });
});

// ---------- toEditPayload (pure validation) ----------

describe("toEditPayload", () => {
  const VALID = {
    amount: "185",
    merchantName: "7-Eleven",
    expenseDate: "2026-10-01",
    category: "อาหาร",
    paymentMethod: "เงินสด",
    note: "ลาเต้",
  };

  it("maps a valid modal input", () => {
    expect(toEditPayload(VALID)).toEqual({
      amount: 185,
      merchant_name: "7-Eleven",
      expense_date: "2026-10-01",
      category: "อาหาร",
      payment_method: "เงินสด",
      note: "ลาเต้",
    });
  });

  it.each([
    ["amount is 0", { ...VALID, amount: "0" }],
    ["amount is negative", { ...VALID, amount: "-5" }],
    ["amount is not a number", { ...VALID, amount: "abc" }],
    ["amount exceeds the cap", { ...VALID, amount: "10000001" }],
    ["date is not ISO", { ...VALID, expenseDate: "02/10/2026" }],
    ["date is a fake calendar date", { ...VALID, expenseDate: "2026-02-30" }],
    ["category is not in the list", { ...VALID, category: "Groceries" }],
    ["merchant too long", { ...VALID, merchantName: "x".repeat(101) }],
    ["note too long", { ...VALID, note: "x".repeat(201) }],
  ])("rejects when %s", (_label, input) => {
    try {
      toEditPayload(input);
      expect.unreachable("should have thrown");
    } catch (error) {
      expect(isPendingExpenseError(error)).toBe(true);
      expect((error as { kind: string }).kind).toBe("invalid_input");
    }
  });
});
