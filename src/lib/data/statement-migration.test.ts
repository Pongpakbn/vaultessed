import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const owner = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const migration = readFileSync(new URL("../../../supabase/migrations/031_statement_provenance.sql", import.meta.url), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
    create table public.expenses (
      id uuid primary key default gen_random_uuid(), user_id uuid not null, amount numeric(12,2) not null,
      expense_date date not null, merchant_name text, category text default 'other', payment_method text,
      source text not null default 'web' constraint expenses_source_check check(source in ('web','import_csv')),
      status text default 'confirmed', note text, updated_at timestamptz default now()
    );
    create table public.incomes (
      id uuid primary key default gen_random_uuid(), user_id uuid not null, amount numeric(12,2) not null,
      income_date date not null, income_type text default 'other', source text not null default 'web', note text,
      updated_at timestamptz default now()
    );
    alter table public.expenses enable row level security;
    alter table public.incomes enable row level security;
    create policy owner on public.expenses to authenticated using (user_id=auth.uid()) with check(user_id=auth.uid());
    create policy owner on public.incomes to authenticated using (user_id=auth.uid()) with check(user_id=auth.uid());
    grant select, insert, update, delete on public.expenses, public.incomes to authenticated;
    insert into public.expenses (id,user_id,amount,expense_date,source,note)
      values ('aaaaaaaa-aaaa-5aaa-8aaa-aaaaaaaaaaaa','${owner}',100,'2026-09-01','web','SCB Statement · Earlier import');
    insert into public.expenses (id,user_id,amount,expense_date,source,note)
      values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','${owner}',100,'2026-09-01','web','SCB Statement · Manually entered');
  `);
  await db.exec(migration);
}, 20000);

afterAll(async () => { await db?.close(); });

async function asUser(id = owner) {
  await db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub', '${id}', false);`);
}

async function insert(table: "expenses" | "incomes", overrides: Record<string, unknown> = {}) {
  const direction = table === "expenses" ? "expense" : "income";
  const origin = {
    version: 1, bank: "SCB", fingerprint: "a".repeat(64), row_key: "1:5", page: 1,
    date: "2026-09-01", description: "Synthetic transaction", amount: 100,
    direction, balance: 900, raw_text: "01/09/2026 Synthetic transaction 100.00 900.00", ...overrides,
  };
  return db.query<{ id: string }>(`insert into public.${table} (user_id,amount,${direction === "expense" ? "expense_date" : "income_date"},source,statement_origin)
    values ($1,100,'2026-09-01','import_scb',$2::jsonb) returning id`, [owner, JSON.stringify(origin)]);
}

describe("statement provenance in PostgreSQL", () => {
  it("marks previous importer records as legacy without relabelling manual notes, and can be reapplied", async () => {
    await db.exec("reset role");
    await db.exec(migration);
    const { rows } = await db.query<{ id: string; source: string; legacy: boolean }>("select id,source,(statement_origin->>'legacy')::boolean as legacy from expenses order by id");
    expect(rows[0]).toMatchObject({ source: "import_scb", legacy: true });
    expect(rows[1]).toMatchObject({ source: "web", legacy: null });
  });

  it.each(["expenses", "incomes"] as const)("retains original metadata and blocks every edit on %s, including stripping provenance", async table => {
    await asUser();
    const result = await insert(table);
    const id = result.rows[0].id;
    for (const changes of ["amount=200", "source='web'", "statement_origin=null", `user_id='${other}'`, "note='edited'", `${table === "expenses" ? "expense_date" : "income_date"}='2026-09-02'`]) {
      await expect(db.query(`update ${table} set ${changes} where id=$1`, [id])).rejects.toThrow("statement_read_only");
    }
    const stored = await db.query<{ statement_origin: { raw_text: string } }>(`select statement_origin from ${table} where id=$1`, [id]);
    expect(stored.rows[0].statement_origin.raw_text).toContain("Synthetic transaction");
    await db.query(`update ${table} set updated_at=now() where id=$1`, [id]);
  });

  it("rejects missing, mismatched, or forged legacy provenance", async () => {
    await asUser();
    for (const overrides of [{ bank: "OTHER" }, { amount: 200 }, { date: "2026-09-02" }, { direction: "income" }, { page: 2 }, { raw_text: "" }, { fingerprint: "invalid" }, { legacy: true }]) {
      await expect(insert("expenses", overrides)).rejects.toThrow("invalid_statement_origin");
    }
    await expect(db.query("insert into expenses (user_id,amount,expense_date,source) values ($1,100,'2026-09-01','import_scb')", [owner])).rejects.toThrow("invalid_statement_origin");
  });

  it("preserves owner RLS and normal editing, while allowing explicit removal of an imported row", async () => {
    await asUser();
    const created = await insert("expenses");
    const id = created.rows[0].id;
    await asUser(other);
    expect((await db.query("select id from expenses where id=$1", [id])).rows).toHaveLength(0);
    await expect(insert("expenses")).rejects.toThrow(/row-level security/);
    await asUser();
    const manual = await db.query<{ id: string }>("insert into expenses (user_id,amount,expense_date) values ($1,100,'2026-09-01') returning id", [owner]);
    await db.query("update expenses set amount=150 where id=$1", [manual.rows[0].id]);
    await db.query("delete from expenses where id=$1", [id]);
    expect((await db.query("select id from expenses where id=$1", [id])).rows).toHaveLength(0);
  });
});
