// Row-level security, proven against the real database: user B must not
// read, change, delete or create rows that belong to user A, and nobody
// may set their own LINE/Discord identity or username, or look up the
// email behind a username. Creates two throwaway users
// with the service key and deletes them (cascading their rows) after.
//
// Opt-in because it needs the network and real keys:
//   RLS_TEST=1 npx vitest run src/lib/data/rls-isolation
// Reads NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
// and SUPABASE_SERVICE_ROLE_KEY from the environment or .env.local.

import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const enabled = process.env.RLS_TEST === "1";
if (enabled && existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

type TestUser = { id: string; client: SupabaseClient };

/** One owned row per table, built for user `userId`. */
const OWNED_ROWS: Record<string, (userId: string) => Record<string, unknown>> = {
  expenses: (user_id) => ({
    user_id, amount: 10, expense_date: "2026-10-01", category: "อาหาร",
    source: "web", status: "confirmed",
  }),
  incomes: (user_id) => ({ user_id, amount: 10, income_date: "2026-10-01" }),
  recurring_bills: (user_id) => ({ user_id, name: "rls", amount: 10, due_day: 5 }),
  budgets: (user_id) => ({ user_id, category: "อาหาร", month_start: "2026-10-01", amount: 10 }),
  financial_settings: (user_id) => ({ user_id, current_balance: 10 }),
  notification_settings: (user_id) => ({ user_id }),
};

describe.skipIf(!enabled)("RLS isolation (live database)", () => {
  let admin: SupabaseClient;
  const created: string[] = [];
  const rowOfA: Record<string, string> = {};
  let a: TestUser;
  let b: TestUser;

  async function makeUser(label: string): Promise<TestUser> {
    const email = `rls.${label}.${randomUUID().slice(0, 8)}@e2etest.local`;
    const password = randomBytes(18).toString("base64url");
    const { data, error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true,
    });
    if (error || !data.user) throw new Error(`createUser: ${error?.message}`);
    created.push(data.user.id);
    const client = createClient(url, anonKey, noSession);
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) throw new Error(`signIn: ${signIn.error.message}`);
    return { id: data.user.id, client };
  }

  beforeAll(async () => {
    admin = createClient(url, serviceKey, noSession);
    a = await makeUser("a");
    b = await makeUser("b");
    for (const [table, build] of Object.entries(OWNED_ROWS)) {
      const { data, error } = await admin.from(table).insert(build(a.id)).select("id").single();
      if (error) throw new Error(`seed ${table}: ${error.message}`);
      rowOfA[table] = (data as { id: string }).id;
    }
  }, 60_000);

  afterAll(async () => {
    for (const id of created) await admin.auth.admin.deleteUser(id);
  });

  describe.each(Object.keys(OWNED_ROWS))("%s", (table) => {
    // Control: the same queries work for the owner, so an empty result
    // for B means "denied", not "broken query".
    it("A can read and update their own row", async () => {
      const read = await a.client.from(table).select("id").eq("id", rowOfA[table]);
      expect(read.data).toHaveLength(1);
      const update = await a.client
        .from(table)
        .update({ updated_at: new Date().toISOString() })
        .eq("id", rowOfA[table])
        .select("id");
      expect(update.error).toBeNull();
      expect(update.data).toHaveLength(1);
    });

    it("B cannot read A's row", async () => {
      const { data, error } = await b.client.from(table).select("id").eq("id", rowOfA[table]);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    });

    it("B cannot update A's row", async () => {
      const { data } = await b.client
        .from(table)
        .update({ updated_at: new Date().toISOString() })
        .eq("id", rowOfA[table])
        .select("id");
      expect(data ?? []).toEqual([]);
    });

    it("B cannot delete A's row", async () => {
      await b.client.from(table).delete().eq("id", rowOfA[table]);
      const { data } = await admin.from(table).select("id").eq("id", rowOfA[table]);
      expect(data).toHaveLength(1);
    });

    it("B cannot create a row owned by A", async () => {
      const { error } = await b.client.from(table).insert(OWNED_ROWS[table](a.id));
      expect(error).not.toBeNull();
    });
  });

  it("B cannot read A's profile", async () => {
    const { data } = await b.client.from("profiles").select("id").eq("id", a.id);
    expect(data).toEqual([]);
  });

  it.each(["line_user_id", "discord_user_id"])(
    "A cannot set their own %s",
    async (column) => {
      const { error } = await a.client
        .from("profiles")
        .update({ [column]: "Uattacker" })
        .eq("id", a.id);
      expect(error?.code).toBe("42501");
      const { data } = await admin.from("profiles").select(column).eq("id", a.id).single();
      expect((data as unknown as Record<string, unknown>)[column]).toBeNull();
    }
  );

  it("A cannot change their own username", async () => {
    const before = await admin.from("profiles").select("username").eq("id", a.id).single();
    expect(before.data?.username).toMatch(/^[a-z0-9_.]{3,20}$/);
    const { error } = await a.client
      .from("profiles")
      .update({ username: "taken.over" })
      .eq("id", a.id);
    expect(error?.code).toBe("42501");
    const after = await admin.from("profiles").select("username").eq("id", a.id).single();
    expect(after.data?.username).toBe(before.data?.username);
  });

  it("signed-in and anonymous callers cannot map a username to an email", async () => {
    const { data: profile } = await admin.from("profiles").select("username").eq("id", a.id).single();
    const anon = createClient(url, anonKey, noSession);
    for (const client of [b.client, anon]) {
      const { data, error } = await client.rpc("login_email_for_username", {
        p_username: profile?.username,
      });
      expect(error?.code).toBe("42501");
      expect(data).toBeNull();
    }
    const asService = await admin.rpc("login_email_for_username", { p_username: profile?.username });
    expect(asService.data).toMatch(/@e2etest\.local$/);
  });

  it.each(["line_link_codes", "line_link_attempts"])(
    "signed-in users have no access to %s",
    async (table) => {
      const { error } = await a.client.from(table).select("*").limit(1);
      expect(error?.code).toBe("42501"); // permission denied, not "table missing"
    }
  );

  it("signed-in users cannot call the service-only bill payment", async () => {
    const { error } = await b.client.rpc("pay_recurring_bill_for_user", {
      p_user_id: a.id,
      p_bill_id: rowOfA.recurring_bills,
      p_due_date: "2026-10-05",
      p_source: "web",
    });
    expect(error?.code).toBe("42501");
  });

  it("B cannot pay A's bill through the web RPC; A can", async () => {
    const asB = await b.client.rpc("pay_recurring_bill", {
      p_bill_id: rowOfA.recurring_bills,
      p_due_date: "2026-10-05",
    });
    expect(asB.error?.message).toContain("bill_not_found");
    const asA = await a.client.rpc("pay_recurring_bill", {
      p_bill_id: rowOfA.recurring_bills,
      p_due_date: "2026-10-05",
    });
    expect(asA.error).toBeNull();
    expect(asA.data).toMatchObject({ user_id: a.id, source: "web", status: "confirmed" });
  });

  it("B cannot read A's notification log", async () => {
    const { data: log, error } = await admin
      .from("notification_logs")
      .insert({ user_id: a.id, notification_type: "daily_summary", period_key: "rls-test", status: "sent" })
      .select("id")
      .single();
    if (error) throw new Error(`seed notification_logs: ${error.message}`);
    const { data } = await b.client.from("notification_logs").select("id").eq("id", log.id);
    expect(data).toEqual([]);
  });
});
