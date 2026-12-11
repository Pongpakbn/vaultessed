import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const owner = "11111111-1111-4111-8111-111111111111";
const migration = (file: string) => readFileSync(new URL(`../../../supabase/migrations/${file}`, import.meta.url), "utf8");
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated;
    create role anon;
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
  `);
  await db.exec(migration("031_statement_provenance.sql"));
  await db.exec(migration("048_statement_banks.sql"));
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${owner}', false);`);
}, 20000);
afterAll(async () => { await db?.close(); });

type Table = "expenses" | "incomes";
const origin = (table: Table, overrides: Record<string, unknown> = {}) => ({
  version: 1, bank: "KBANK", fingerprint: "a".repeat(64), row_key: "1:5", page: 1, date: "2026-09-01",
  description: "Synthetic transaction", amount: 100, direction: table === "expenses" ? "expense" : "income", balance: 900,
  raw_text: "01/09/2026 Synthetic transaction 100.00 900.00", ...overrides,
});
const insert = (table: Table, source: string, statementOrigin: unknown) =>
  db.query<{ id: string }>(`insert into public.${table} (user_id,amount,${table === "expenses" ? "expense_date" : "income_date"},source,statement_origin)
    values ($1,100,'2026-09-01',$2,$3::jsonb) returning id`, [owner, source, statementOrigin == null ? null : JSON.stringify(statementOrigin)]);

describe("048 statements from other banks", () => {
  it.each(["expenses", "incomes"] as const)("accepts a %s row whose origin names the same bank as its source", async table => {
    await insert(table, "import_kbank", origin(table));
    await insert(table, "import_scb", origin(table, { bank: "SCB" }));
  });
  it("rejects an origin that names a different bank than the source", async () => {
    await expect(insert("expenses", "import_kbank", origin("expenses", { bank: "SCB" }))).rejects.toThrow("invalid_statement_origin");
    await expect(insert("incomes", "import_scb", origin("incomes", { bank: "KBANK" }))).rejects.toThrow("invalid_statement_origin");
  });
  it("still demands the full origin for every statement source", async () => {
    for (const overrides of [{ amount: 200 }, { date: "2026-09-02" }, { direction: "income" }, { page: 2 }, { raw_text: "" }, { fingerprint: "invalid" }, { legacy: true }]) {
      await expect(insert("expenses", "import_kbank", origin("expenses", overrides))).rejects.toThrow("invalid_statement_origin");
    }
    await expect(insert("expenses", "import_kbank", null)).rejects.toThrow("invalid_statement_origin");
  });
  it("rejects malformed sources on expenses and keeps import_csv free of statement origins", async () => {
    await expect(insert("expenses", "import_KBANK", origin("expenses"))).rejects.toThrow(/expenses_source_check/);
    await expect(insert("expenses", "bogus", null)).rejects.toThrow(/expenses_source_check/);
    await expect(insert("expenses", "import_k", origin("expenses", { bank: "K" }))).rejects.toThrow(/expenses_source_check/);
    await expect(insert("expenses", "web", origin("expenses"))).rejects.toThrow("invalid_statement_source");
    await expect(insert("expenses", "import_csv", origin("expenses"))).rejects.toThrow("invalid_statement_source");
    await insert("expenses", "import_csv", null);
  });
  it.each(["expenses", "incomes"] as const)("keeps %s rows from any bank read-only", async table => {
    const id = (await insert(table, "import_kbank", origin(table))).rows[0].id;
    for (const changes of ["amount=200", "source='web'", "statement_origin=null", "note='edited'"]) {
      await expect(db.query(`update ${table} set ${changes} where id=$1`, [id])).rejects.toThrow("statement_read_only");
    }
    await db.query(`update ${table} set updated_at=now() where id=$1`, [id]);
  });
  it("can be applied twice", async () => {
    await db.exec("reset role");
    await db.exec(migration("048_statement_banks.sql"));
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${owner}', false);`);
  });
});
