// Unit tests for createIncomeFromDiscord with a stubbed Supabase
// client — no network, no real database. The stub records inserts so
// tests can assert exactly what would have been written.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  createIncomeFromDiscord,
  isIncomeServiceError,
  toIncomeInputFromDiscord,
} from "./income-service";

// ---------- Supabase stub ----------

type StubOptions = {
  /** Profile id returned by the discord_user_id lookup, or null. */
  profileId?: string | null;
  /** Error to raise from the profiles lookup. */
  profileError?: unknown;
  /** Error to raise from the incomes insert. */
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
                          : { id: options.profileId, display_name: "แม็กซ์" },
                      error: null,
                    },
            }),
          }),
        };
      }
      if (table === "incomes") {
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

/** Echoes the insert payload back as a stored incomes row. */
function storedRowFor(payload: Record<string, unknown>) {
  return {
    id: "income-id-1",
    user_id: payload.user_id,
    amount: payload.amount,
    income_date: payload.income_date,
    income_type: payload.income_type,
    source: payload.source,
    note: payload.note,
    created_at: "2026-10-01T10:00:00.000Z",
    updated_at: "2026-10-01T10:00:00.000Z",
  };
}

const LINKED = { profileId: "profile-uuid-1" };

/** Fixed instant for deterministic date-default tests (Sep 29 in Bangkok). */
const NOW = new Date("2026-09-28T17:30:00Z");

const VALID = { amount: 45000, incomeType: "เงินเดือน" };

// ---------- createIncomeFromDiscord ----------

describe("createIncomeFromDiscord — success", () => {
  it("creates an income from validated input", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    const income = await createIncomeFromDiscord(
      supabase,
      "discord-user-1",
      { ...VALID, note: " เงินเดือนเดือนแรก " },
      { now: NOW }
    );

    expect(income.amount).toBe(45000);
    expect(income.incomeType).toBe("เงินเดือน");
    expect(income.note).toBe("เงินเดือนเดือนแรก");
    expect(captured.inserted).toHaveLength(1);
  });

  it("writes with the linked profile's id — never a caller-supplied one", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await createIncomeFromDiscord(supabase, "discord-user-1", VALID, {
      now: NOW,
    });

    expect(captured.inserted[0].user_id).toBe("profile-uuid-1");
  });

  it("always records source=discord_text", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await createIncomeFromDiscord(supabase, "discord-user-1", VALID, {
      now: NOW,
    });

    expect(captured.inserted[0].source).toBe("discord_text");
  });

  it("defaults the date to today in Asia/Bangkok", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    // NOW is 2026-09-28 17:30 UTC → Bangkok is already on 2026-09-29.
    await createIncomeFromDiscord(
      supabase,
      "discord-user-1",
      { ...VALID, date: null },
      { now: NOW }
    );

    expect(captured.inserted[0].income_date).toBe("2026-09-29");
  });

  it("keeps an explicit valid date instead of defaulting", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await createIncomeFromDiscord(
      supabase,
      "discord-user-1",
      { ...VALID, date: "2026-10-01" },
      { now: NOW }
    );

    expect(captured.inserted[0].income_date).toBe("2026-10-01");
  });

  it("stores null for an omitted note", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await createIncomeFromDiscord(
      supabase,
      "discord-user-1",
      { ...VALID, note: "   " },
      { now: NOW }
    );

    expect(captured.inserted[0].note).toBeNull();
  });
});

describe("createIncomeFromDiscord — validation failures", () => {
  it.each([
    ["amount is 0", { ...VALID, amount: 0 }],
    ["amount is negative", { ...VALID, amount: -50 }],
    ["amount is NaN", { ...VALID, amount: Number.NaN }],
    ["amount exceeds the ceiling", { ...VALID, amount: 10_000_000.01 }],
    ["type is blank", { ...VALID, incomeType: "   " }],
    ["type is not in the allowed list", { ...VALID, incomeType: "ของขวัญ" }],
    ["date has a non-ISO format", { ...VALID, date: "01/10/2026" }],
    ["date is a fake calendar date", { ...VALID, date: "2026-02-30" }],
    ["note is too long", { ...VALID, note: "x".repeat(201) }],
  ])("rejects when %s", async (_label, input) => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub(LINKED, captured);

    await expect(
      createIncomeFromDiscord(supabase, "discord-user-1", input, { now: NOW })
    ).rejects.toSatisfy((error: unknown) =>
      isIncomeServiceError(error) && error.kind === "invalid_input"
    );
    expect(captured.inserted).toHaveLength(0);
  });

  it("rejects an empty discord user id (internal guard)", async () => {
    const supabase = makeSupabaseStub(LINKED);
    await expect(
      createIncomeFromDiscord(supabase, "  ", VALID, { now: NOW })
    ).rejects.toMatchObject({ kind: "invalid_input" });
  });
});

describe("createIncomeFromDiscord — account linking", () => {
  it("throws account_not_linked when no profile matches", async () => {
    const captured = { inserted: [] as Record<string, unknown>[] };
    const supabase = makeSupabaseStub({ profileId: null }, captured);

    await expect(
      createIncomeFromDiscord(supabase, "discord-user-1", VALID, { now: NOW })
    ).rejects.toMatchObject({ kind: "account_not_linked" });
    // Nothing may be written when the account is not linked.
    expect(captured.inserted).toHaveLength(0);
  });

  it("translates a profiles lookup failure to kind=database", async () => {
    const supabase = makeSupabaseStub({
      profileError: Object.assign(new Error("connection refused"), {
        code: "XX000",
      }),
    });

    await expect(
      createIncomeFromDiscord(supabase, "discord-user-1", VALID, { now: NOW })
    ).rejects.toSatisfy((error: unknown) =>
      isIncomeServiceError(error) && error.kind === "database"
    );
  });
});

describe("createIncomeFromDiscord — database errors", () => {
  it("maps an insert error to kind=database", async () => {
    const supabase = makeSupabaseStub({
      ...LINKED,
      insertError: Object.assign(new Error("relation does not exist"), {
        code: "42P01",
      }),
    });

    await expect(
      createIncomeFromDiscord(supabase, "discord-user-1", VALID, { now: NOW })
    ).rejects.toSatisfy((error: unknown) =>
      isIncomeServiceError(error) &&
      error.kind === "database" &&
      error.message.includes("relation does not exist")
    );
  });
});

// ---------- toIncomeInputFromDiscord (pure mapping) ----------

describe("toIncomeInputFromDiscord", () => {
  it("produces the shared IncomeInput shape with source", () => {
    const input = toIncomeInputFromDiscord(
      { amount: 1500.5, incomeType: "ฟรีแลนซ์", note: null, date: "2026-10-01" },
      NOW
    );

    expect(input).toEqual({
      amount: 1500.5,
      incomeDate: "2026-10-01",
      incomeType: "ฟรีแลนซ์",
      note: null,
      source: "discord_text",
    });
  });

  it("isIncomeServiceError narrows correctly", () => {
    expect(isIncomeServiceError(new Error("plain"))).toBe(false);
  });
});
