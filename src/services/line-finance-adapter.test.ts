// Unit tests for the LINE finance adapter with a stubbed Supabase
// client — no network, no real database, no LINE API. Mirrors the
// Discord bot's service tests: identity always comes from the
// account link, ownership filters every read/write.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  cancelPendingExpenseForLineUser,
  confirmPendingExpenseForLineUser,
  createExpenseFromLine,
  createPendingExpenseFromLine,
  isLineExpenseError,
  isPendingExpenseError,
  toExpenseInputFromLine,
  updatePendingExpenseForLineUser,
} from "./line-finance-adapter";
import type { ReceiptExtraction } from "@/lib/ocr/receipt-ocr";

// ---------- Supabase stub ----------

type ProfileRow = { id: string; display_name: string | null };

type ExpenseRowLike = Record<string, unknown> & { id: string; user_id: string };

type StubConfig = {
  /** Result of the profiles.line_user_id lookup (null = not linked). */
  profile?: ProfileRow | null;
  /** Result of the ownership-filtered expense load. */
  expense?: ExpenseRowLike | null;
  /** Row returned by an expenses UPDATE .select().single(). */
  updateResult?: ExpenseRowLike | null;
};

type Calls = {
  profileLookups: { column: string; value: string }[];
  inserts: Record<string, unknown>[];
  updates: { payload: Record<string, unknown>; filters: { column: string; value: unknown }[] }[];
  loads: { column: string; value: unknown }[][];
};

function makeSupabaseStub(
  config: StubConfig = {},
  calls: Calls = {
    profileLookups: [],
    inserts: [],
    updates: [],
    loads: [],
  }
): SupabaseClient {
  const stub = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: (column: string, value: string) => {
              calls.profileLookups.push({ column, value });
              return {
                maybeSingle: async () => ({
                  data: config.profile ?? null,
                  error: null,
                }),
              };
            },
          }),
        };
      }
      if (table === "expenses") {
        return {
          insert: (payload: Record<string, unknown>) => {
            calls.inserts.push(payload);
            return {
              select: () => ({
                single: async () => ({
                  data: storedRowFor(payload),
                  error: null,
                }),
              }),
            };
          },
          select: () => ({
            eq: (column: string, value: unknown) => ({
              eq: (column2: string, value2: unknown) => ({
                maybeSingle: async () => {
                  calls.loads.push([
                    { column, value },
                    { column: column2, value: value2 },
                  ]);
                  return { data: config.expense ?? null, error: null };
                },
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            const filters: { column: string; value: unknown }[] = [];
            calls.updates.push({ payload, filters });
            const eqBuilder: {
              eq: (column: string, value: unknown) => typeof eqBuilder;
              select: () => { single: () => Promise<{ data: ExpenseRowLike | null; error: unknown }> };
            } = {
              eq: (column: string, value: unknown) => {
                filters.push({ column, value });
                return eqBuilder;
              },
              select: () => ({
                single: async () => ({
                  data: config.updateResult ?? null,
                  error: null,
                }),
              }),
            };
            return eqBuilder;
          },
        };
      }
      throw new Error(`unexpected table: ${table}`);
    },
  };
  return stub as unknown as SupabaseClient;
}

/** Echoes an insert payload back as a stored expenses row. */
function storedRowFor(payload: Record<string, unknown>): ExpenseRowLike {
  return {
    id: "expense-id-1",
    user_id: String(payload.user_id ?? ""),
    ...payload,
    created_at: "2026-10-02T10:00:00.000Z",
    updated_at: "2026-10-02T10:00:00.000Z",
  };
}

const LINKED_PROFILE: ProfileRow = {
  id: "11111111-1111-1111-1111-111111111111",
  display_name: "แม็กซ์",
};

const EXPENSE_ID = "22222222-2222-2222-2222-222222222222";
const LINE_USER_ID = "U1234567890abcdef1234567890abcdef";

function pendingRow(overrides: Record<string, unknown> = {}): ExpenseRowLike {
  return {
    id: EXPENSE_ID,
    user_id: LINKED_PROFILE.id,
    amount: "185.00",
    merchant_name: "ร้านกาแฟ",
    expense_date: "2026-10-02",
    category: "อาหาร",
    payment_method: null,
    source: "line_receipt",
    status: "pending",
    note: "สร้างจากสลิป รอการยืนยัน",
    ai_confidence: "0.900",
    created_at: "2026-10-02T10:00:00.000Z",
    updated_at: "2026-10-02T10:00:00.000Z",
    ...overrides,
  };
}

const EXTRACTION: ReceiptExtraction = {
  amount: 185,
  merchantName: "ร้านกาแฟ",
  expenseDate: "2026-10-02",
  paymentMethod: "เงินสด",
  category: "อาหาร",
  confidence: 0.9,
};

const FIXED_NOW = new Date("2026-10-02T03:00:00.000Z"); // 10:00 Bangkok

// ---------- createExpenseFromLine (text) ----------

describe("createExpenseFromLine", () => {
  it("inserts a confirmed line_text expense for the linked user", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub({ profile: LINKED_PROFILE }, calls);

    const expense = await createExpenseFromLine(
      supabase,
      LINE_USER_ID,
      { amount: 120, category: "อาหาร", merchant: "ร้านกาแฟ" },
      { now: FIXED_NOW }
    );

    expect(calls.profileLookups).toEqual([
      { column: "line_user_id", value: LINE_USER_ID },
    ]);
    expect(calls.inserts).toHaveLength(1);
    expect(calls.inserts[0]).toMatchObject({
      user_id: LINKED_PROFILE.id,
      amount: 120,
      merchant_name: "ร้านกาแฟ",
      expense_date: "2026-10-02", // Bangkok calendar day of FIXED_NOW
      category: "อาหาร",
      source: "line_text",
      status: "confirmed",
    });
    expect(expense.source).toBe("line_text");
    expect(expense.status).toBe("confirmed");
  });

  it("writes nothing and throws account_not_linked when no profile matches", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub({ profile: null }, calls);

    await expect(
      createExpenseFromLine(supabase, LINE_USER_ID, {
        amount: 120,
        category: "อาหาร",
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineExpenseError(error) && error.kind === "account_not_linked"
    );
    expect(calls.inserts).toHaveLength(0);
  });

  it("rejects invalid input before any database roundtrip", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub({ profile: LINKED_PROFILE }, calls);

    for (const input of [
      { amount: 0, category: "อาหาร" },
      { amount: -5, category: "อาหาร" },
      { amount: 120, category: "ไม่มีหมวดนี้" },
      { amount: 120, category: "อาหาร", merchant: "x".repeat(101) },
      { amount: 120, category: "อาหาร", date: "2026-02-30" },
    ]) {
      await expect(
        createExpenseFromLine(supabase, LINE_USER_ID, input)
      ).rejects.toSatisfy((error: unknown) =>
        isLineExpenseError(error) && error.kind === "invalid_input"
      );
    }
    expect(calls.profileLookups).toHaveLength(0);
    expect(calls.inserts).toHaveLength(0);
  });

  it("caps the amount at 10,000,000", async () => {
    const supabase = makeSupabaseStub({ profile: LINKED_PROFILE });
    await expect(
      createExpenseFromLine(supabase, LINE_USER_ID, {
        amount: 10_000_001,
        category: "อาหาร",
      })
    ).rejects.toSatisfy((error: unknown) =>
      isLineExpenseError(error) && error.kind === "invalid_input"
    );
  });
});

// ---------- toExpenseInputFromLine ----------

describe("toExpenseInputFromLine", () => {
  it("defaults the date to the Bangkok calendar day", () => {
    const input = toExpenseInputFromLine(
      { amount: 45, category: "เดินทาง" },
      new Date("2026-10-01T17:30:00.000Z") // 00:30 Bangkok on 10-02
    );
    expect(input.expenseDate).toBe("2026-10-02");
    expect(input.source).toBe("line_text");
    expect(input.status).toBe("confirmed");
  });
});

// ---------- createPendingExpenseFromLine (receipt) ----------

describe("createPendingExpenseFromLine", () => {
  it("creates a pending line_receipt expense with OCR confidence", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub({ profile: LINKED_PROFILE }, calls);

    const expense = await createPendingExpenseFromLine(
      supabase,
      LINE_USER_ID,
      EXTRACTION
    );

    expect(calls.inserts).toHaveLength(1);
    expect(calls.inserts[0]).toMatchObject({
      user_id: LINKED_PROFILE.id,
      amount: 185,
      source: "line_receipt",
      status: "pending",
      ai_confidence: 0.9,
      note: "สร้างจากสลิป รอการยืนยัน",
    });
    expect(expense?.status).toBe("pending");
  });

  it("inserts NOTHING when the amount is unreadable (never 0)", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub({ profile: LINKED_PROFILE }, calls);

    const expense = await createPendingExpenseFromLine(supabase, LINE_USER_ID, {
      ...EXTRACTION,
      amount: null,
    });

    expect(expense).toBeNull();
    expect(calls.inserts).toHaveLength(0);
  });

  it("throws account_not_linked before any insert", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub({ profile: null }, calls);

    await expect(
      createPendingExpenseFromLine(supabase, LINE_USER_ID, EXTRACTION)
    ).rejects.toSatisfy((error: unknown) =>
      isLineExpenseError(error) && error.kind === "account_not_linked"
    );
    expect(calls.inserts).toHaveLength(0);
  });
});

// ---------- pending review actions ----------

describe("confirmPendingExpenseForLineUser", () => {
  it("confirms with ownership + pending guards in the UPDATE", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub(
      {
        profile: LINKED_PROFILE,
        expense: pendingRow(),
        updateResult: pendingRow({ status: "confirmed" }),
      },
      calls
    );

    const expense = await confirmPendingExpenseForLineUser(
      supabase,
      EXPENSE_ID,
      LINE_USER_ID
    );

    expect(expense.status).toBe("confirmed");
    expect(calls.updates).toHaveLength(1);
    expect(calls.updates[0].payload).toEqual({ status: "confirmed" });
    expect(calls.updates[0].filters).toEqual([
      { column: "id", value: EXPENSE_ID },
      { column: "user_id", value: LINKED_PROFILE.id },
      { column: "status", value: "pending" },
    ]);
  });

  it("treats someone else's expense as not_found (indistinguishable)", async () => {
    const supabase = makeSupabaseStub({ profile: LINKED_PROFILE, expense: null });

    await expect(
      confirmPendingExpenseForLineUser(supabase, EXPENSE_ID, LINE_USER_ID)
    ).rejects.toSatisfy((error: unknown) =>
      isPendingExpenseError(error) && error.kind === "not_found"
    );
  });

  it("rejects a non-uuid expense id before any query", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub({ profile: LINKED_PROFILE }, calls);

    await expect(
      confirmPendingExpenseForLineUser(supabase, "not-a-uuid", LINE_USER_ID)
    ).rejects.toSatisfy((error: unknown) =>
      isPendingExpenseError(error) && error.kind === "not_found"
    );
    expect(calls.profileLookups).toHaveLength(0);
    expect(calls.loads).toHaveLength(0);
  });

  it("rejects when the expense is no longer pending", async () => {
    const supabase = makeSupabaseStub({
      profile: LINKED_PROFILE,
      expense: pendingRow({ status: "confirmed" }),
    });

    await expect(
      confirmPendingExpenseForLineUser(supabase, EXPENSE_ID, LINE_USER_ID)
    ).rejects.toSatisfy((error: unknown) =>
      isPendingExpenseError(error) && error.kind === "not_pending"
    );
  });
});

describe("cancelPendingExpenseForLineUser", () => {
  it("cancels (never deletes) with the same guards", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub(
      {
        profile: LINKED_PROFILE,
        expense: pendingRow(),
        updateResult: pendingRow({ status: "cancelled" }),
      },
      calls
    );

    const expense = await cancelPendingExpenseForLineUser(
      supabase,
      EXPENSE_ID,
      LINE_USER_ID
    );

    expect(expense.status).toBe("cancelled");
    expect(calls.updates[0].payload).toEqual({ status: "cancelled" });
  });
});

describe("updatePendingExpenseForLineUser", () => {
  it("updates fields and keeps status pending", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub(
      {
        profile: LINKED_PROFILE,
        expense: pendingRow(),
        updateResult: pendingRow({ amount: "200.00", merchant_name: "ร้านใหม่" }),
      },
      calls
    );

    const expense = await updatePendingExpenseForLineUser(
      supabase,
      EXPENSE_ID,
      LINE_USER_ID,
      {
        amount: "200",
        merchantName: "ร้านใหม่",
        expenseDate: "2026-10-02",
        category: "อาหาร",
      }
    );

    expect(expense.amount).toBe(200);
    expect(calls.updates[0].payload).toMatchObject({
      amount: 200,
      merchant_name: "ร้านใหม่",
    });
    expect(calls.updates[0].filters).toEqual([
      { column: "id", value: EXPENSE_ID },
      { column: "user_id", value: LINKED_PROFILE.id },
      { column: "status", value: "pending" },
    ]);
  });

  it("rejects an invalid edit payload before any write", async () => {
    const calls: Calls = { profileLookups: [], inserts: [], updates: [], loads: [] };
    const supabase = makeSupabaseStub({ profile: LINKED_PROFILE }, calls);

    await expect(
      updatePendingExpenseForLineUser(supabase, EXPENSE_ID, LINE_USER_ID, {
        amount: 0,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isPendingExpenseError(error) && error.kind === "invalid_input"
    );
    expect(calls.updates).toHaveLength(0);
  });
});
