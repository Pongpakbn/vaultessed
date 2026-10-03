// Unit tests for the notification-settings data layer with a stubbed
// Supabase client — no network, no real database. The stub records
// the upsert payload so tests assert exactly which columns a toggle
// change writes (partial upsert: only the changed switch).

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  defaultNotificationToggles,
  fetchNotificationSettings,
  isNotificationSettingsError,
  saveNotificationSettings,
} from "./notification-settings";

// ---------- Supabase stub ----------

type SettingsRow = {
  id: string;
  user_id: string;
  daily_summary_enabled: boolean;
  monthly_summary_enabled: boolean;
  bill_reminder_enabled: boolean;
  budget_warning_enabled: boolean;
  pending_receipt_reminder_enabled: boolean;
  created_at: string;
  updated_at: string;
};

function fullRow(user_id: string, overrides: Partial<SettingsRow> = {}): SettingsRow {
  return {
    id: `row-${user_id}`,
    user_id,
    daily_summary_enabled: false,
    monthly_summary_enabled: false,
    bill_reminder_enabled: false,
    budget_warning_enabled: false,
    pending_receipt_reminder_enabled: false,
    created_at: "2026-10-03T00:00:00.000Z",
    updated_at: "2026-10-03T00:00:00.000Z",
    ...overrides,
  };
}

type StubOptions = {
  /** Row returned by select (null = no settings yet). */
  row?: SettingsRow | null;
  /** Row returned after upsert (defaults to a fresh full row). */
  upsertResult?: SettingsRow;
  /** PostgREST-style error from upsert. */
  upsertError?: unknown;
};

type Captured = {
  upsertPayload: Record<string, unknown> | null;
  onConflict: string | null;
};

function makeSupabaseStub(
  options: StubOptions = {},
  captured: Captured = { upsertPayload: null, onConflict: null }
): SupabaseClient {
  const stub = {
    from(table: string) {
      if (table !== "notification_settings") {
        throw new Error(`unexpected table: ${table}`);
      }
      return {
        // fetch path: select().eq().maybeSingle()
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: options.row ?? null,
              error: null,
            }),
          }),
        }),
        // save path: upsert(payload, {onConflict}).select().single()
        upsert: (payload: Record<string, unknown>, opts: { onConflict?: string }) => {
          captured.upsertPayload = payload;
          captured.onConflict = opts?.onConflict ?? null;
          return {
            select: () => ({
              single: async () => ({
                data: options.upsertResult ?? fullRow("whoever"),
                error: options.upsertError ?? null,
              }),
            }),
          };
        },
      };
    },
  };
  return stub as unknown as SupabaseClient;
}

const USER_ID = "profile-uuid-1";

// ---------- fetchNotificationSettings ----------

describe("fetchNotificationSettings", () => {
  it("maps an existing row to camelCase toggles", async () => {
    const supabase = makeSupabaseStub({
      row: fullRow(USER_ID, { daily_summary_enabled: true }),
    });

    const settings = await fetchNotificationSettings(supabase, USER_ID);

    expect(settings).toMatchObject({
      id: `row-${USER_ID}`,
      userId: USER_ID,
      dailySummaryEnabled: true,
      monthlySummaryEnabled: false,
      billReminderEnabled: false,
      budgetWarningEnabled: false,
      pendingReceiptReminderEnabled: false,
    });
  });

  it("returns every switch OFF when no row exists (opt-in model)", async () => {
    const supabase = makeSupabaseStub({ row: null });

    const settings = await fetchNotificationSettings(supabase, USER_ID);

    expect(settings).toEqual(defaultNotificationToggles(USER_ID));
    expect(settings.dailySummaryEnabled).toBe(false);
  });
});

// ---------- saveNotificationSettings ----------

describe("saveNotificationSettings", () => {
  it("creates settings on the first toggle-on (insert via upsert)", async () => {
    const captured: Captured = { upsertPayload: null, onConflict: null };
    const supabase = makeSupabaseStub(
      {
        upsertResult: fullRow(USER_ID, { daily_summary_enabled: true }),
      },
      captured
    );

    const saved = await saveNotificationSettings(supabase, USER_ID, {
      dailySummaryEnabled: true,
    });

    expect(saved.dailySummaryEnabled).toBe(true);
    expect(captured.onConflict).toBe("user_id");
    // Only user_id + the changed column — never the other switches.
    expect(captured.upsertPayload).toEqual({
      user_id: USER_ID,
      daily_summary_enabled: true,
    });
  });

  it("updates one toggle without touching the others (partial payload)", async () => {
    const captured: Captured = { upsertPayload: null, onConflict: null };
    const supabase = makeSupabaseStub(
      {
        upsertResult: fullRow(USER_ID, {
          bill_reminder_enabled: true,
          pending_receipt_reminder_enabled: false,
        }),
      },
      captured
    );

    await saveNotificationSettings(supabase, USER_ID, {
      billReminderEnabled: true,
    });

    expect(captured.upsertPayload).toEqual({
      user_id: USER_ID,
      bill_reminder_enabled: true,
    });
  });

  it("accepts several toggles at once (e.g. /notify on in LINE)", async () => {
    const captured: Captured = { upsertPayload: null, onConflict: null };
    const supabase = makeSupabaseStub({}, captured);

    await saveNotificationSettings(supabase, USER_ID, {
      billReminderEnabled: true,
      pendingReceiptReminderEnabled: true,
    });

    expect(captured.upsertPayload).toEqual({
      user_id: USER_ID,
      bill_reminder_enabled: true,
      pending_receipt_reminder_enabled: true,
    });
  });

  it("rejects an empty change set", async () => {
    const supabase = makeSupabaseStub();

    await expect(
      saveNotificationSettings(supabase, USER_ID, {})
    ).rejects.toSatisfy((error: unknown) =>
      isNotificationSettingsError(error) && error.kind === "invalid_input"
    );
  });

  it("wraps a database error in the typed error", async () => {
    const supabase = makeSupabaseStub({
      upsertError: Object.assign(new Error("boom"), {
        code: "XX000",
        details: null,
        hint: null,
      }),
    });

    await expect(
      saveNotificationSettings(supabase, USER_ID, { dailySummaryEnabled: true })
    ).rejects.toSatisfy((error: unknown) =>
      isNotificationSettingsError(error) && error.kind === "database"
    );
  });
});
