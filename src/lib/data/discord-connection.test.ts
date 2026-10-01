// Unit tests for the Discord account-link data layer with a stubbed
// Supabase client — no network, no real database. The stub records
// the update payload and the id filter so tests can assert exactly
// what would have been written and to whose row.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  getDiscordConnectionStatus,
  isDiscordConnectionError,
  linkDiscordAccount,
  unlinkDiscordAccount,
} from "./discord-connection";

// ---------- Supabase stub ----------

type ProfileLinkRow = { id: string; discord_user_id: string | null };

type StubOptions = {
  /** Row returned by the query/update, or null for "no row". */
  row?: ProfileLinkRow | null;
  /** PostgREST-style error returned by the terminal call. */
  error?: unknown;
};

type Captured = {
  payload: Record<string, unknown> | null;
  matchedUserId: string | null;
};

function makeSupabaseStub(
  options: StubOptions = {},
  captured: Captured = { payload: null, matchedUserId: null }
): SupabaseClient {
  const stub = {
    from(table: string) {
      if (table !== "profiles") {
        throw new Error(`unexpected table: ${table}`);
      }
      return {
        // getDiscordConnectionStatus path: select().eq().maybeSingle()
        select: () => ({
          eq: (_column: string, value: string) => {
            captured.matchedUserId = value;
            return {
              maybeSingle: async () => ({
                data: options.row ?? null,
                error: options.error ?? null,
              }),
            };
          },
        }),
        // link/unlink path: update().eq().select().single()
        update: (payload: Record<string, unknown>) => {
          captured.payload = payload;
          return {
            eq: (_column: string, value: string) => {
              captured.matchedUserId = value;
              return {
                select: () => ({
                  single: async () => ({
                    data: options.row ?? null,
                    error: options.error ?? null,
                  }),
                }),
              };
            },
          };
        },
      };
    },
  };
  return stub as unknown as SupabaseClient;
}

const USER_ID = "profile-uuid-1";
const DISCORD_ID = "1554535507684237375";

/** PostgREST errors arrive as Error instances carrying a `code`. */
function pgError(code: string, message: string) {
  return Object.assign(new Error(message), { code, details: null, hint: null });
}

const DUPLICATE_ERROR = pgError(
  "23505",
  'duplicate key value violates unique constraint "profiles_discord_user_id_key"'
);

// ---------- getDiscordConnectionStatus ----------

describe("getDiscordConnectionStatus", () => {
  it("reports connected with the discord id when linked", async () => {
    const supabase = makeSupabaseStub({
      row: { id: USER_ID, discord_user_id: DISCORD_ID },
    });
    const status = await getDiscordConnectionStatus(supabase, USER_ID);
    expect(status).toEqual({ connected: true, discordUserId: DISCORD_ID });
  });

  it("reports disconnected when the id is null or the row is missing", async () => {
    const linkedNull = makeSupabaseStub({
      row: { id: USER_ID, discord_user_id: null },
    });
    expect(await getDiscordConnectionStatus(linkedNull, USER_ID)).toEqual({
      connected: false,
      discordUserId: null,
    });

    const noRow = makeSupabaseStub({ row: null });
    expect(await getDiscordConnectionStatus(noRow, USER_ID)).toEqual({
      connected: false,
      discordUserId: null,
    });
  });

  it("filters by the caller's user id", async () => {
    const captured: Captured = { payload: null, matchedUserId: null };
    const supabase = makeSupabaseStub({ row: null }, captured);
    await getDiscordConnectionStatus(supabase, USER_ID);
    expect(captured.matchedUserId).toBe(USER_ID);
  });

  it("wraps database errors", async () => {
    const supabase = makeSupabaseStub({
      error: pgError("XX000", "connection refused"),
    });
    await expect(
      getDiscordConnectionStatus(supabase, USER_ID)
    ).rejects.toSatisfy((error: unknown) =>
      isDiscordConnectionError(error) && error.kind === "database"
    );
  });
});

// ---------- linkDiscordAccount ----------

describe("linkDiscordAccount", () => {
  it("writes the discord id to the caller's own row and returns connected", async () => {
    const captured: Captured = { payload: null, matchedUserId: null };
    const supabase = makeSupabaseStub(
      { row: { id: USER_ID, discord_user_id: DISCORD_ID } },
      captured
    );

    const status = await linkDiscordAccount(supabase, USER_ID, DISCORD_ID);

    expect(status).toEqual({ connected: true, discordUserId: DISCORD_ID });
    expect(captured.payload).toEqual({ discord_user_id: DISCORD_ID });
    expect(captured.matchedUserId).toBe(USER_ID); // own row only
  });

  it("trims the discord id before writing", async () => {
    const captured: Captured = { payload: null, matchedUserId: null };
    const supabase = makeSupabaseStub(
      { row: { id: USER_ID, discord_user_id: DISCORD_ID } },
      captured
    );
    await linkDiscordAccount(supabase, USER_ID, `  ${DISCORD_ID}  `);
    expect(captured.payload).toEqual({ discord_user_id: DISCORD_ID });
  });

  it("maps a unique-index violation (23505) to already_linked_to_other", async () => {
    const supabase = makeSupabaseStub({ error: DUPLICATE_ERROR });
    await expect(
      linkDiscordAccount(supabase, USER_ID, DISCORD_ID)
    ).rejects.toSatisfy((error: unknown) =>
      isDiscordConnectionError(error) &&
      error.kind === "already_linked_to_other" &&
      error.message.includes("บัญชีอื่น")
    );
  });

  it("rejects malformed discord ids before touching the database", async () => {
    for (const bad of ["", "   ", "abc", "12 34", "x".repeat(30)]) {
      const captured: Captured = { payload: null, matchedUserId: null };
      const supabase = makeSupabaseStub({}, captured);
      await expect(
        linkDiscordAccount(supabase, USER_ID, bad)
      ).rejects.toSatisfy((error: unknown) =>
        isDiscordConnectionError(error) && error.kind === "invalid_input"
      );
      expect(captured.payload).toBeNull(); // nothing was written
    }
  });

  it("maps a missing profile row (PGRST116) to not_found", async () => {
    const supabase = makeSupabaseStub({
      error: pgError("PGRST116", "JSON object requested, multiple (or no) rows returned"),
    });
    await expect(
      linkDiscordAccount(supabase, USER_ID, DISCORD_ID)
    ).rejects.toSatisfy((error: unknown) =>
      isDiscordConnectionError(error) && error.kind === "not_found"
    );
  });

  it("wraps other database errors without losing the message", async () => {
    const supabase = makeSupabaseStub({
      error: pgError("XX000", "connection refused"),
    });
    await expect(
      linkDiscordAccount(supabase, USER_ID, DISCORD_ID)
    ).rejects.toSatisfy((error: unknown) =>
      isDiscordConnectionError(error) &&
      error.kind === "database" &&
      error.message.includes("connection refused")
    );
  });
});

// ---------- unlinkDiscordAccount ----------

describe("unlinkDiscordAccount", () => {
  it("clears the discord id on the caller's own row", async () => {
    const captured: Captured = { payload: null, matchedUserId: null };
    const supabase = makeSupabaseStub(
      { row: { id: USER_ID, discord_user_id: null } },
      captured
    );

    const status = await unlinkDiscordAccount(supabase, USER_ID);

    expect(status).toEqual({ connected: false, discordUserId: null });
    expect(captured.payload).toEqual({ discord_user_id: null });
    expect(captured.matchedUserId).toBe(USER_ID); // own row only
  });

  it("wraps database errors", async () => {
    const supabase = makeSupabaseStub({
      error: pgError("XX000", "connection refused"),
    });
    await expect(unlinkDiscordAccount(supabase, USER_ID)).rejects.toSatisfy(
      (error: unknown) =>
        isDiscordConnectionError(error) && error.kind === "database"
    );
  });
});
