// Pairing-code linking tests — the web issues a code (owner session),
// the LINE side consumes it (service role). Stubbed Supabase client,
// same style as the other data-layer suites.

import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  consumeLineLinkCode,
  createLineLinkCode,
  getLineConnectionStatus,
  unlinkLineAccount,
} from "@/lib/data/line-link";

type Row = Record<string, unknown>;

function makeSupabase(config: {
  profilesByLineId?: Row | null;
  linkCodeRow?: Row | null;
  attemptRow?: Row | null;
}) {
  const calls = {
    upserts: [] as Row[],
    attemptUpserts: [] as Row[],
    attemptDeletes: 0,
    codeLookups: 0,
    updates: [] as Row[],
    deletes: [] as Row[],
  };
  const supabase = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: config.profilesByLineId ?? null,
                error: null,
              }),
            }),
          }),
          update: (payload: Row) => {
            calls.updates.push(payload);
            return {
              eq: async () => ({ data: null, error: null }),
            };
          },
        };
      }
      if (table === "line_link_attempts") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: config.attemptRow ?? null,
                error: null,
              }),
            }),
          }),
          upsert: async (payload: Row) => {
            calls.attemptUpserts.push(payload);
            return { error: null };
          },
          delete: () => ({
            eq: async () => {
              calls.attemptDeletes += 1;
              return { error: null };
            },
          }),
        };
      }
      if (table === "line_link_codes") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                calls.codeLookups += 1;
                return { data: config.linkCodeRow ?? null, error: null };
              },
            }),
          }),
          upsert: (payload: Row) => {
            calls.upserts.push(payload);
            return { error: null };
          },
          delete: () => ({
            eq: async () => {
              calls.deletes.push({});
              return { error: null };
            },
          }),
        };
      }
      throw new Error(`unexpected table: ${table}`);
    },
  } as unknown as SupabaseClient;
  return { supabase, calls };
}

const USER = "11111111-1111-1111-1111-111111111111";

describe("getLineConnectionStatus", () => {
  it("reports linked with the LINE id from the profile", async () => {
    const { supabase } = makeSupabase({
      profilesByLineId: { id: USER, line_user_id: "U123" },
    });
    expect(await getLineConnectionStatus(supabase, USER)).toEqual({
      linked: true,
      lineUserId: "U123",
    });
  });
});

describe("unlinkLineAccount", () => {
  it("clears the LINE id on the user's profile and reports unlinked", async () => {
    const { supabase, calls } = makeSupabase({});
    expect(await unlinkLineAccount(supabase, USER)).toEqual({
      linked: false,
      lineUserId: null,
    });
    expect(calls.updates).toEqual([{ line_user_id: null }]);
  });
});

describe("createLineLinkCode", () => {
  it("upserts a 6-digit code with a future expiry", async () => {
    const { supabase, calls } = makeSupabase({});
    const { code, expiresAt } = await createLineLinkCode(supabase, USER);
    expect(code).toMatch(/^\d{6}$/);
    expect(expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(calls.upserts[0]).toMatchObject({ user_id: USER, code });
  });
});

describe("consumeLineLinkCode", () => {
  const future = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  it("links and burns the code", async () => {
    const { supabase, calls } = makeSupabase({
      linkCodeRow: { user_id: USER, code: "123456", expires_at: future },
      profilesByLineId: null,
    });
    const result = await consumeLineLinkCode(supabase, "U999", "123456");
    expect(result).toEqual({ kind: "linked" });
    expect(calls.updates[0]).toEqual({ line_user_id: "U999" });
    expect(calls.deletes).toHaveLength(1);
    expect(calls.attemptDeletes).toBe(1);
  });

  it("invalid when the code is unknown or expired", async () => {
    const missing = makeSupabase({ linkCodeRow: null });
    expect(await consumeLineLinkCode(missing.supabase, "U1", "000000")).toEqual({
      kind: "invalid_code",
    });
    const expired = makeSupabase({
      linkCodeRow: { user_id: USER, code: "123456", expires_at: "2020-01-01T00:00:00Z" },
    });
    expect(await consumeLineLinkCode(expired.supabase, "U1", "123456")).toEqual({
      kind: "invalid_code",
    });
  });

  it("already_linked when this LINE id already maps to the same user", async () => {
    const { supabase } = makeSupabase({
      linkCodeRow: { user_id: USER, code: "123456", expires_at: future },
      profilesByLineId: { id: USER },
    });
    expect(await consumeLineLinkCode(supabase, "U1", "123456")).toEqual({
      kind: "already_linked",
    });
  });

  it("line_taken when this LINE id belongs to another account", async () => {
    const { supabase } = makeSupabase({
      linkCodeRow: { user_id: USER, code: "123456", expires_at: future },
      profilesByLineId: { id: "99999999-9999-9999-9999-999999999999" },
    });
    expect(await consumeLineLinkCode(supabase, "U1", "123456")).toEqual({
      kind: "line_taken",
    });
  });

  describe("failed-attempt limit", () => {
    const recent = new Date(Date.now() - 60 * 1000).toISOString();
    const stale = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    it("counts a wrong code against this LINE user", async () => {
      const { supabase, calls } = makeSupabase({
        linkCodeRow: null,
        attemptRow: { failed_count: 2, window_started_at: recent },
      });
      expect(await consumeLineLinkCode(supabase, "U1", "000000")).toEqual({
        kind: "invalid_code",
      });
      expect(calls.attemptUpserts[0]).toEqual({
        line_user_id: "U1",
        failed_count: 3,
        window_started_at: recent,
      });
    });

    it("refuses without checking the code after 5 failures in the window", async () => {
      const { supabase, calls } = makeSupabase({
        linkCodeRow: { user_id: USER, code: "123456", expires_at: future },
        attemptRow: { failed_count: 5, window_started_at: recent },
      });
      expect(await consumeLineLinkCode(supabase, "U1", "123456")).toEqual({
        kind: "rate_limited",
      });
      expect(calls.codeLookups).toBe(0);
      expect(calls.updates).toHaveLength(0);
    });

    it("starts a fresh window once the old one has passed", async () => {
      const { supabase, calls } = makeSupabase({
        linkCodeRow: null,
        attemptRow: { failed_count: 5, window_started_at: stale },
      });
      expect(await consumeLineLinkCode(supabase, "U1", "000000")).toEqual({
        kind: "invalid_code",
      });
      expect(calls.attemptUpserts[0]).toMatchObject({
        line_user_id: "U1",
        failed_count: 1,
      });
      expect(calls.attemptUpserts[0].window_started_at).not.toBe(stale);
    });
  });
});
