// Row-level security, proven against the real database: user B must not
// read, change, delete or create rows that belong to user A, and nobody
// may set their own LINE/Discord identity. Creates two throwaway users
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

  describe("CSV import (migrations 026, 027)", () => {
    const hash = () => randomBytes(32).toString("hex");
    const expenseRows = [
      { expense_date: "2026-10-01", amount: 55, merchant_name: "rls coffee", category: "อาหาร", import_hash: hash() },
      { expense_date: "2026-10-02", amount: 80, merchant_name: "rls taxi", category: "เดินทาง", import_hash: hash() },
    ];
    const incomeRows = [
      { income_date: "2026-10-03", amount: 15000, income_type: "เงินเดือน", note: "rls salary", import_hash: hash() },
    ];
    const importArgs = { p_file_name: "rls.csv", p_expenses: expenseRows, p_incomes: incomeRows };
    let batchOfA: string;

    async function batchExpenses(batchId: string) {
      const { data } = await admin.from("expenses").select("user_id, source, status").eq("import_batch_id", batchId);
      return data ?? [];
    }

    async function batchIncomes(batchId: string) {
      const { data } = await admin.from("incomes").select("user_id, source, income_type, note").eq("import_batch_id", batchId);
      return data ?? [];
    }

    beforeAll(async () => {
      const { data, error } = await a.client.rpc("import_transactions", importArgs);
      if (error) throw new Error(`import as A: ${error.message}`);
      expect(data).toMatchObject({ expenses_inserted: 2, incomes_inserted: 1, skipped: 0 });
      batchOfA = (data as { batch_id: string }).batch_id;
    });

    it("A's import writes A's confirmed import_csv expenses and incomes", async () => {
      const rows = await batchExpenses(batchOfA);
      expect(rows).toHaveLength(2);
      for (const row of rows) expect(row).toEqual({ user_id: a.id, source: "import_csv", status: "confirmed" });
      expect(await batchIncomes(batchOfA)).toEqual([
        { user_id: a.id, source: "import_csv", income_type: "เงินเดือน", note: "rls salary" },
      ]);
      const { data } = await admin.from("import_batches").select("user_id, row_count").eq("id", batchOfA).single();
      expect(data).toEqual({ user_id: a.id, row_count: 3 });
    });

    it("re-importing the same rows is a no-op and keeps no empty batch", async () => {
      const { data, error } = await a.client.rpc("import_transactions", importArgs);
      expect(error).toBeNull();
      expect(data).toEqual({ batch_id: null, expenses_inserted: 0, incomes_inserted: 0, skipped: 3 });
    });

    it.each([
      ["an expense with a non-positive amount", { p_expenses: [{ ...expenseRows[0], amount: 0, import_hash: hash() }], p_incomes: [] }],
      ["an income without a type", { p_expenses: [], p_incomes: [{ ...incomeRows[0], income_type: " ", import_hash: hash() }] }],
      ["an income with a note over 200 characters", { p_expenses: [], p_incomes: [{ ...incomeRows[0], note: "x".repeat(201), import_hash: hash() }] }],
    ])("rejects %s", async (_, rows) => {
      const { error } = await a.client.rpc("import_transactions", { p_file_name: "bad.csv", ...rows });
      expect(error?.message).toContain("invalid_row");
    });

    it("rejects an empty import", async () => {
      const { error } = await a.client.rpc("import_transactions", { p_file_name: "x.csv", p_expenses: [], p_incomes: [] });
      expect(error?.message).toContain("invalid_row_count");
    });

    it("B cannot read A's batch or its incomes", async () => {
      const { data, error } = await b.client.from("import_batches").select("id").eq("id", batchOfA);
      expect(error).toBeNull();
      expect(data).toEqual([]);
      const incomes = await b.client.from("incomes").select("id").eq("import_batch_id", batchOfA);
      expect(incomes.error).toBeNull();
      expect(incomes.data).toEqual([]);
    });

    it("B cannot delete (undo) A's batch", async () => {
      await b.client.from("import_batches").delete().eq("id", batchOfA);
      const { data } = await admin.from("import_batches").select("id").eq("id", batchOfA);
      expect(data).toHaveLength(1);
      expect(await batchExpenses(batchOfA)).toHaveLength(2);
      expect(await batchIncomes(batchOfA)).toHaveLength(1);
    });

    it("nobody inserts a batch directly, not even for themselves", async () => {
      const { error } = await a.client.from("import_batches").insert({ user_id: a.id, file_name: "x.csv" });
      expect(error?.code).toBe("42501");
    });

    it("B cannot attach an expense to A's batch", async () => {
      const { error } = await b.client
        .from("expenses")
        .insert({ ...OWNED_ROWS.expenses(b.id), import_batch_id: batchOfA });
      expect(error?.code).toBe("23503");
    });

    it("B cannot attach an income to A's batch", async () => {
      const { error } = await b.client
        .from("incomes")
        .insert({ ...OWNED_ROWS.incomes(b.id), import_batch_id: batchOfA });
      expect(error?.code).toBe("23503");
    });

    it("B calling the RPC with A's rows writes only B's own rows", async () => {
      const { data, error } = await b.client.rpc("import_transactions", importArgs);
      expect(error).toBeNull();
      const batchOfB = (data as { batch_id: string }).batch_id;
      const rows = [...(await batchExpenses(batchOfB)), ...(await batchIncomes(batchOfB))];
      expect(rows).toHaveLength(3);
      for (const row of rows) expect(row.user_id).toBe(b.id);
      expect(await batchExpenses(batchOfA)).toHaveLength(2);
      expect(await batchIncomes(batchOfA)).toHaveLength(1);
    });

    it("signed-out callers cannot import", async () => {
      const anon = createClient(url, anonKey, noSession);
      const { error } = await anon.rpc("import_transactions", importArgs);
      expect(error?.code).toBe("42501");
    });

    it("A's undo deletes the batch, its expenses and its incomes", async () => {
      const { data, error } = await a.client.from("import_batches").delete().eq("id", batchOfA).select("id");
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(await batchExpenses(batchOfA)).toEqual([]);
      expect(await batchIncomes(batchOfA)).toEqual([]);
    });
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
