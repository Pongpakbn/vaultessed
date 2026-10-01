// Unit tests for createExpenseFromDiscord with a stubbed Supabase
// client — no network, no real database. The stub records inserts so
// tests can assert exactly what would have been written.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  createExpenseFromDiscord,
  isExpenseServiceError,
  resolveLinkedDiscordAccount,
  toExpenseInputFromDiscord,
} from "./expense-service";

// ---------- Supabase stub ----------

type StubOptions = {
  /** Profile id returned by the discord_user_id lookup, or null. */
  profileId?: string | null;
  /** display_name returned with the profile (defaults to "แม็กซ์"). */
  displayName?: string | null;
  /** Error to raise from the profiles lookup. */
  profileError?: unknown;
  /** Error to raise from the expenses insert. */
  insertError?: unknown;
};

type Captured = { inserted: Record<string, unknown>[] };

function makeSupabaseStub(
  options: StubOptions = {},
  captured: Captured = { inserted: [] }
): SupabaseClient {
  const stub = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () =>
                options.profileError
                  ? { data: null, error: options.profileError }
                  : {
                      data:
                        options.profileId == null
                          ? null
                          : {
                              id: options.profileId,
                              display_name:
                                options.displayName === undefined
                                  ? "แม็กซ์"
                                  : options.displayName,
                            },
                      error: null,
                    },
            }),
          }),
        };
      }
      if (table === "expenses") {
        return {
          insert: (payload: Record<string, unknown>) => {
            captured.inserted.push(payload);
            return {
              select: () => ({
                single: async () =>
                  options.insertError
                    ? { data: null, error: options.insertError }
                    : { data: storedRowFor(payload), error: null },
              }),
            };
          },
        };
      }
      throw new Error(`unexpected table: ${table}`);
    },
  };
  return stub as unknown as SupabaseClient;
}

/** Echoes the insert payload back as a stored expenses row. */
function storedRowFor(payload: Record<string, unknown>) {
  return {
    id: "expense-id-1",
    user_id: payload.user_id,
    amount: payload.amount,
    merchant_name: payload.merchant_name,
    expense_date: payload.expense_date,
    category: payload.category,
    payment_method: payload.payment_method,
    source: payload.source,
    status: payload.status,
    note: payload.note,
    created_at: "2026-09-29T10:00:00.000Z",
    updated_at: "2026-09-29T10:00:00.000Z",
  };
}

const VALID = { amount: 120, category: "อาหาร" };
const LINKED = { profileId: "profile-uuid-1" };

/** Fixed instant for deterministic date-default tests (Sep 29 in Bangkok). */
const NOW = new Date("2026-09-28T17:30:00Z");

// ---------- createExpenseFromDiscord ----------

describe("createExpenseFromDiscord — success", () => {
  it("creates an expense from validated input", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    const expense = await createExpenseFromDiscord(
      supabase,
      "discord-user-1",
      { ...VALID, merchant: " ร้านกาแฟ ", note: "ลาเต้ " },
      { now: NOW }
    );

    expect(expense.amount).toBe(120);
    expect(expense.category).toBe("อาหาร");
    expect(expense.merchantName).toBe("ร้านกาแฟ");
    expect(expense.note).toBe("ลาเต้");
    expect(captured.inserted).toHaveLength(1);
  });

  it("writes with the linked profile's id — never a caller-supplied one", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await createExpenseFromDiscord(supabase, "discord-user-1", VALID, {
      now: NOW,
    });

    expect(captured.inserted[0].user_id).toBe("profile-uuid-1");
  });

  it("always records source=discord_text and status=confirmed", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await createExpenseFromDiscord(supabase, "discord-user-1", VALID, {
      now: NOW,
    });

    expect(captured.inserted[0].source).toBe("discord_text");
    expect(captured.inserted[0].status).toBe("confirmed");
  });

  it("defaults the date to today in Asia/Bangkok", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    // NOW is 2026-09-28 17:30 UTC → Bangkok is already on 2026-09-29.
    await createExpenseFromDiscord(
      supabase,
      "discord-user-1",
      { ...VALID, date: null },
      { now: NOW }
    );

    expect(captured.inserted[0].expense_date).toBe("2026-09-29");
  });

  it("keeps an explicit valid date instead of defaulting", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await createExpenseFromDiscord(
      supabase,
      "discord-user-1",
      { ...VALID, date: "2026-09-01" },
      { now: NOW }
    );

    expect(captured.inserted[0].expense_date).toBe("2026-09-01");
  });

  it("stores null for omitted merchant/note", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await createExpenseFromDiscord(
      supabase,
      "discord-user-1",
      { ...VALID, merchant: "  ", note: undefined },
      { now: NOW }
    );

    expect(captured.inserted[0].merchant_name).toBeNull();
    expect(captured.inserted[0].note).toBeNull();
  });
});

describe("createExpenseFromDiscord — validation failures", () => {
  it.each([
    ["amount is 0", { ...VALID, amount: 0 }],
    ["amount is negative", { ...VALID, amount: -50 }],
    ["amount is NaN", { ...VALID, amount: Number.NaN }],
    ["amount exceeds the sanity ceiling", { ...VALID, amount: 10_000_000.01 }],
  ])("rejects when %s (%s)", async (_label, input) => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await expect(
      createExpenseFromDiscord(supabase, "discord-user-1", input, { now: NOW })
    ).rejects.toMatchObject({
      kind: "invalid_input",
      message: expect.stringContaining("จำนวนเงิน"),
    });
    expect(captured.inserted).toHaveLength(0);
  });

  it("rejects a category outside the allowed list", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await expect(
      createExpenseFromDiscord(
        supabase,
        "discord-user-1",
        { ...VALID, category: "groceries" },
        { now: NOW }
      )
    ).rejects.toMatchObject({
      kind: "invalid_input",
      message: expect.stringContaining("หมวดหมู่ไม่ถูกต้อง"),
    });
    expect(captured.inserted).toHaveLength(0);
  });

  it.each([
    ["non-ISO format", "29/09/2026"],
    ["fake calendar date", "2026-02-30"],
    ["not zero-padded", "2026-9-1"],
  ])("rejects a date with %s", async (_label, date) => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await expect(
      createExpenseFromDiscord(supabase, "discord-user-1", { ...VALID, date }, { now: NOW })
    ).rejects.toMatchObject({
      kind: "invalid_input",
      message: expect.stringContaining("รูปแบบวันที่ไม่ถูกต้อง"),
    });
    expect(captured.inserted).toHaveLength(0);
  });

  it("rejects a merchant longer than 100 characters", async () => {
    const supabase = makeSupabaseStub(LINKED);
    await expect(
      createExpenseFromDiscord(
        supabase,
        "discord-user-1",
        { ...VALID, merchant: "x".repeat(101) },
        { now: NOW }
      )
    ).rejects.toMatchObject({ kind: "invalid_input" });
  });

  it("rejects a note longer than 200 characters", async () => {
    const supabase = makeSupabaseStub(LINKED);
    await expect(
      createExpenseFromDiscord(
        supabase,
        "discord-user-1",
        { ...VALID, note: "x".repeat(201) },
        { now: NOW }
      )
    ).rejects.toMatchObject({ kind: "invalid_input" });
  });

  it("rejects an empty discord user id (internal guard)", async () => {
    const supabase = makeSupabaseStub(LINKED);
    await expect(
      createExpenseFromDiscord(supabase, "  ", VALID, { now: NOW })
    ).rejects.toMatchObject({ kind: "invalid_input" });
  });
});

describe("createExpenseFromDiscord — account linking", () => {
  it("throws account_not_linked when no profile matches", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub({ profileId: null }, captured);

    await expect(
      createExpenseFromDiscord(supabase, "discord-user-1", VALID, { now: NOW })
    ).rejects.toMatchObject({
      kind: "account_not_linked",
      message: "กรุณาเชื่อมบัญชี Discord กับ Dashboard ก่อน",
    });
    // Nothing may be written when the account is not linked.
    expect(captured.inserted).toHaveLength(0);
  });

  it("rethrows a profiles lookup failure as database", async () => {
    const supabase = makeSupabaseStub({
      // Real PostgREST errors are Error instances carrying a code.
      profileError: Object.assign(new Error("connection refused"), {
        code: "XX000",
      }),
    });

    await expect(
      createExpenseFromDiscord(supabase, "discord-user-1", VALID, { now: NOW })
    ).rejects.toMatchObject({
      kind: "database",
      message: expect.stringContaining("profiles lookup failed"),
    });
  });
});

describe("createExpenseFromDiscord — database errors", () => {
  it("maps a Supabase insert error to kind=database", async () => {
    const supabase = makeSupabaseStub({
      ...LINKED,
      insertError: Object.assign(new Error("relation does not exist"), {
        code: "42P01",
      }),
    });

    await expect(
      createExpenseFromDiscord(supabase, "discord-user-1", VALID, { now: NOW })
    ).rejects.toMatchObject({
      kind: "database",
      message: expect.stringContaining("relation does not exist"),
    });
  });
});

// ---------- resolveLinkedDiscordAccount ----------

describe("resolveLinkedDiscordAccount", () => {
  it("returns the linked profile's user id and display name", async () => {
    const supabase = makeSupabaseStub({
      profileId: "profile-uuid-1",
      displayName: "แม็กซ์",
    });
    const account = await resolveLinkedDiscordAccount(supabase, "discord-user-1");
    expect(account).toEqual({ userId: "profile-uuid-1", displayName: "แม็กซ์" });
  });

  it("trims the display name and falls back when blank", async () => {
    const trimmed = makeSupabaseStub({
      profileId: "profile-uuid-1",
      displayName: "  แม็กซ์  ",
    });
    expect(
      (await resolveLinkedDiscordAccount(trimmed, "discord-user-1"))?.displayName
    ).toBe("แม็กซ์");

    const blank = makeSupabaseStub({
      profileId: "profile-uuid-1",
      displayName: null,
    });
    expect(
      (await resolveLinkedDiscordAccount(blank, "discord-user-1"))?.displayName
    ).toBe("ผู้ใช้");
  });

  it("returns null when no profile is linked", async () => {
    const supabase = makeSupabaseStub({ profileId: null });
    expect(
      await resolveLinkedDiscordAccount(supabase, "discord-user-1")
    ).toBeNull();
  });

  it("rethrows lookup failures as database errors", async () => {
    const supabase = makeSupabaseStub({
      profileError: Object.assign(new Error("connection refused"), {
        code: "XX000",
      }),
    });
    await expect(
      resolveLinkedDiscordAccount(supabase, "discord-user-1")
    ).rejects.toMatchObject({
      kind: "database",
      message: expect.stringContaining("profiles lookup failed"),
    });
  });
});

// ---------- toExpenseInputFromDiscord (pure mapping) ----------

describe("toExpenseInputFromDiscord", () => {
  it("produces the shared ExpenseInput shape", () => {
    const input = toExpenseInputFromDiscord(
      { amount: 89.5, category: "เดินทาง", merchant: null, note: null, date: "2026-09-29" },
      NOW
    );

    expect(input).toEqual({
      amount: 89.5,
      merchantName: null,
      expenseDate: "2026-09-29",
      category: "เดินทาง",
      paymentMethod: null,
      source: "discord_text",
      status: "confirmed",
      note: null,
    });
  });

  it("isExpenseServiceError narrows correctly", () => {
    try {
      toExpenseInputFromDiscord({ amount: 0, category: "อาหาร" }, NOW);
      expect.unreachable("should have thrown");
    } catch (error) {
      expect(isExpenseServiceError(error)).toBe(true);
      expect(isExpenseServiceError(new Error("plain"))).toBe(false);
    }
  });
});
