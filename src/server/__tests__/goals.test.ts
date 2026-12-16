import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { AppError } from "../../domain/errors";
import { createApp } from "../app";
import type { Db } from "../db/client";
import * as schema from "../db/schema";
import { createScope } from "../db/user-scope";
import { createGoalsService } from "../services/goals.service";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

// Same table as supabase/migrations/037 minus the auth.users foreign key and RLS (PGlite has no auth schema).
const DDL = `
create table savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  target_amount numeric(12,2) not null check (target_amount > 0 and target_amount <= 100000000),
  saved_amount numeric(12,2) not null default 0 check (saved_amount >= 0 and saved_amount <= 100000000),
  target_date date check (target_date between date '2000-01-01' and date '2200-12-31'),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index savings_goals_name_idx on savings_goals(user_id, lower(btrim(name)));
create role authenticated;
grant all on savings_goals to authenticated;
alter table savings_goals enable row level security;
create policy own on savings_goals to authenticated
  using (user_id = nullif(current_setting('request.jwt.claim.sub', true), '')::uuid)
  with check (user_id = nullif(current_setting('request.jwt.claim.sub', true), '')::uuid);`;

let pg: PGlite;
let db: Db;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(DDL);
  db = drizzle({ client: pg, schema }) as unknown as Db;
  app = createApp({
    // Test sign-in: the user id travels in a header. Production verifies the Workspace session cookie instead.
    verifyAuth: async (headers) => {
      const id = headers.get("x-test-user");
      if (!id) throw AppError.unauthorized();
      return { id } as Awaited<ReturnType<import("../middleware/auth").VerifyAuth>>;
    },
    goals: createGoalsService(createScope(db)),
    transactions: {} as never,
    accounts: {} as never,
    bills: {} as never,
    settings: {} as never,
    docs: false,
  });
});

beforeEach(async () => { await pg.exec("truncate savings_goals"); });

const call = (user: string | null, method: string, path: string, body?: unknown) =>
  app.request(`/api/v1/goals${path}`, {
    method,
    headers: { ...(user ? { "x-test-user": user } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const input = { name: "เที่ยวญี่ปุ่น", targetAmount: 45000, savedAmount: 0, targetDate: null };

describe("auth", () => {
  it.each([["GET", ""], ["POST", ""], ["PATCH", "/33333333-3333-4333-8333-333333333333"], ["DELETE", "/33333333-3333-4333-8333-333333333333"]])("%s without a session is 401", async (method, path) => {
    const res = await call(null, method, path, method === "GET" || method === "DELETE" ? undefined : input);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });
});

describe("validation", () => {
  it("accepts 19.99", async () => {
    const res = await call(ALICE, "POST", "", { ...input, targetAmount: 19.99 });
    expect(res.status).toBe(201);
    expect((await res.json()).targetAmount).toBe(19.99);
  });
  it.each([
    [{ ...input, targetAmount: -1 }],
    [{ ...input, targetAmount: 10.005 }],
    [{ ...input, savedAmount: -1 }],
    [{ ...input, name: " " }],
    [{ ...input, targetDate: "2027-13-01" }],
  ])("rejects %o with 400 BAD_REQUEST", async (body) => {
    const res = await call(ALICE, "POST", "", body);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "BAD_REQUEST" } });
  });
  it("rejects a malformed id and a malformed body", async () => {
    expect((await call(ALICE, "DELETE", "/not-a-uuid")).status).toBe(400);
    const res = await app.request("/api/v1/goals", { method: "POST", headers: { "x-test-user": ALICE, "content-type": "application/json" }, body: "{oops" });
    expect(res.status).toBe(400);
  });
});

describe("CRUD", () => {
  it("creates, lists, edits, archives and deletes", async () => {
    const created = await (await call(ALICE, "POST", "", input)).json();
    expect(created).toMatchObject({ name: "เที่ยวญี่ปุ่น", targetAmount: 45000, savedAmount: 0, targetDate: null, isArchived: false });

    expect(await (await call(ALICE, "GET", "")).json()).toHaveLength(1);

    const edited = await (await call(ALICE, "PATCH", `/${created.id}`, { savedAmount: 12000.5, targetDate: "2027-04-01" })).json();
    expect(edited).toMatchObject({ savedAmount: 12000.5, targetDate: "2027-04-01", name: "เที่ยวญี่ปุ่น" });

    const archived = await (await call(ALICE, "PATCH", `/${created.id}`, { isArchived: true })).json();
    expect(archived.isArchived).toBe(true);

    expect((await call(ALICE, "DELETE", `/${created.id}`)).status).toBe(204);
    expect(await (await call(ALICE, "GET", "")).json()).toEqual([]);
    expect((await call(ALICE, "DELETE", `/${created.id}`)).status).toBe(404);
  });

  it("answers 409 for a duplicate name, ignoring case and spaces", async () => {
    await call(ALICE, "POST", "", { ...input, name: "Trip" });
    const res = await call(ALICE, "POST", "", { ...input, name: " trip " });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: "CONFLICT" } });
  });
});

describe("one user never sees another's goals", () => {
  it("filters list, update and delete by user id", async () => {
    const mine = await (await call(ALICE, "POST", "", input)).json();
    expect(await (await call(BOB, "GET", "")).json()).toEqual([]);
    expect((await call(BOB, "PATCH", `/${mine.id}`, { name: "hijacked" })).status).toBe(404);
    expect((await call(BOB, "DELETE", `/${mine.id}`)).status).toBe(404);
    expect(await (await call(ALICE, "GET", "")).json()).toMatchObject([{ name: "เที่ยวญี่ปุ่น" }]);
  });
  it("lets two users use the same goal name", async () => {
    expect((await call(ALICE, "POST", "", input)).status).toBe(201);
    expect((await call(BOB, "POST", "", input)).status).toBe(201);
  });
});

describe("missing migration", () => {
  it("answers 503 MIGRATION_MISSING when the table does not exist", async () => {
    const empty = new PGlite();
    await empty.exec("create role authenticated");
    const broken = createApp({
      verifyAuth: async () => ({ id: ALICE }) as never,
      goals: createGoalsService(createScope(drizzle({ client: empty, schema }) as unknown as Db)),
      transactions: {} as never,
      accounts: {} as never,
      bills: {} as never,
      settings: {} as never,
      docs: false,
    });
    const res = await broken.request("/api/v1/goals", { headers: { "x-test-user": ALICE } });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: { code: "MIGRATION_MISSING" } });
  });
});
