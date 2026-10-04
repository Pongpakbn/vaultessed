// Unit tests for the shared income write path with a stubbed Supabase
// client — no network, no real database. The stub records the insert
// payload so tests can assert exactly what would have been written.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  assertValidIncomeInput,
  insertIncomeRow,
  isIncomesError,
} from "./incomes-core";
import type { IncomeInput } from "@/types/finance";

// ---------- Supabase stub ----------

type StubOptions = {
  /** Row echoed back by the insert, or null to use a default. */
  row?: Record<string, unknown> | null;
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
      if (table !== "incomes") {
        throw new Error(`unexpected table: ${table}`);
      }
      return {
        insert: (payload: Record<string, unknown>) => {
          captured.inserted.push(payload);
          return {
            select: () => ({
              single: async () => ({
                data:
                  options.row ??
                  (options.error ? null : storedRowFor(payload)),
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

function pgError(code: string, message: string) {
  return Object.assign(new Error(message), { code });
}

const VALID: IncomeInput & { source: string } = {
  amount: 45000,
  incomeDate: "2026-10-01",
  incomeType: "เงินเดือน",
  note: null,
  source: "web",
};

// ---------- insertIncomeRow ----------

describe("insertIncomeRow", () => {
  it("inserts through the injected client and maps the stored row", async () => {
    const captured: Captured = { inserted: [] };
    const supabase = makeSupabaseStub({}, captured);

    const income = await insertIncomeRow(supabase, "profile-uuid-1", VALID);

    expect(captured.inserted).toHaveLength(1);
    expect(captured.inserted[0]).toEqual({
      user_id: "profile-uuid-1",
      amount: 45000,
      income_date: "2026-10-01",
      income_type: "เงินเดือน",
      source: "web",
      note: null,
    });
    expect(income).toMatchObject({
      id: "income-id-1",
      userId: "profile-uuid-1",
      amount: 45000,
      incomeType: "เงินเดือน",
      source: "web",
    });
  });

  it("keeps the caller's source — the channel is never inferred", async () => {
    const captured: Captured = { inserted: [] };
    const supabase = makeSupabaseStub({}, captured);
    await insertIncomeRow(supabase, "profile-uuid-1", {
      ...VALID,
      source: "discord_text",
    });
    expect(captured.inserted[0].source).toBe("discord_text");
  });

  it("validates before touching the database", async () => {
    const captured: Captured = { inserted: [] };
    const supabase = makeSupabaseStub({}, captured);

    await expect(
      insertIncomeRow(supabase, "profile-uuid-1", { ...VALID, amount: 0 })
    ).rejects.toSatisfy((error: unknown) =>
      isIncomesError(error) && error.kind === "invalid_input"
    );
    expect(captured.inserted).toHaveLength(0);
  });

  it("wraps database errors without losing the message", async () => {
    const supabase = makeSupabaseStub({
      error: pgError("XX000", "connection refused"),
    });
    await expect(
      insertIncomeRow(supabase, "profile-uuid-1", VALID)
    ).rejects.toSatisfy((error: unknown) =>
      isIncomesError(error) &&
      error.kind === "database" &&
      error.message.includes("connection refused")
    );
  });
});

// ---------- assertValidIncomeInput ----------

describe("assertValidIncomeInput", () => {
  it("accepts a valid payload and rejects the core rule breaks", () => {
    expect(() => assertValidIncomeInput(VALID)).not.toThrow();

    for (const broken of [
      { ...VALID, amount: 0 },
      { ...VALID, amount: -5 },
      { ...VALID, amount: Number.NaN },
      { ...VALID, incomeDate: "" },
      { ...VALID, incomeType: "   " },
    ]) {
      expect(() => assertValidIncomeInput(broken)).toThrowError(
        /amount|incomeDate|incomeType/
      );
    }
  });

  it("rejects amounts above the shared 10M ceiling", () => {
    expect(() =>
      assertValidIncomeInput({ ...VALID, amount: 99_999_999 })
    ).toThrowError(/สูงเกินไป/);
  });

  it("rejects more than two decimal places instead of rounding", () => {
    expect(() =>
      assertValidIncomeInput({ ...VALID, amount: 10.999 })
    ).toThrowError(/ทศนิยม/);
  });
});
