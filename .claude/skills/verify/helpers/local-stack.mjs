// The whole app on this machine with throwaway data: an in-memory Postgres (PGlite) with the real migrations, a stand-in
// for the sign-in service, and `next dev` on top. No Docker, no .env.local values, nothing reaches the hosted database.
//
//   node .claude/skills/verify/helpers/local-stack.mjs [port]     (default 4100; Ctrl+C stops it and the data is gone)
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const PORT = Number(process.argv[2] ?? 4100);
const USER = { id: "11111111-1111-4111-8111-111111111111", email: "verify.local@example.test", name: "Local tester" };

// What Supabase provides before the first migration: roles, the auth schema, default grants and one extension.
const SUPABASE = `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema extensions;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}', created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
create function extensions.moddatetime() returns trigger language plpgsql as $$ begin return jsonb_populate_record(new, jsonb_build_object(tg_argv[0], now())); end $$;
create function public.moddatetime() returns trigger language plpgsql as $$ begin return jsonb_populate_record(new, jsonb_build_object(tg_argv[0], now())); end $$;
grant usage on schema auth, public, extensions to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`;

// The same rows ensure-user.mjs gives the hosted account, dated today so they are always in the current cycle.
const SEED = `
insert into auth.users(id, email, raw_user_meta_data) values ('${USER.id}', '${USER.email}', '{"display_name":"${USER.name}","username":"verify.local"}');
insert into incomes(user_id, income_type, source, amount, income_date) values ('${USER.id}', 'เงินเดือน', 'web', 45000, (now() at time zone 'Asia/Bangkok')::date);
insert into expenses(user_id, category, amount, merchant_name, expense_date, status, payment_method, source)
  select '${USER.id}', c, a, m, (now() at time zone 'Asia/Bangkok')::date, 'confirmed', p, 'web'
  from (values ('อาหาร', 120, 'Noodle shop', 'เงินสด'), ('เดินทาง', 45, 'BTS', 'บัตรเดบิต'), ('อาหาร', 380, 'Sushi', 'โอนเงิน')) as t(c, a, m, p);
insert into recurring_bills(user_id, name, amount, due_day, category, is_active) values ('${USER.id}', 'Rent', 6500, 5, 'ที่อยู่อาศัย', true), ('${USER.id}', 'Phone', 450, 12, 'เดินทาง', true);`;

async function database() {
  const pg = new PGlite();
  await pg.exec(SUPABASE);
  const dir = new URL("supabase/migrations/", new URL("../../../../", import.meta.url));
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
    const sql = readFileSync(new URL(file, dir), "utf8").replace(/create extension[^;]*moddatetime[^;]*;/gi, "");
    await pg.exec(sql).catch((error) => { throw new Error(`migration ${file}: ${error.message}`); });
  }
  await pg.exec(SEED);
  return pg;
}

/** PGlite speaks the Postgres protocol but has no socket. This adds one, for a single client at a time (pool size 1). */
function serve(pg) {
  const server = createTcpServer((socket) => {
    let buffer = Buffer.alloc(0);
    let started = false;
    let queue = Promise.resolve();
    const message = (type, body) => { const head = Buffer.alloc(5); head.write(type); head.writeInt32BE(body.length + 4, 1); return Buffer.concat([head, body]); };
    const parameter = (key, value) => message("S", Buffer.from(`${key}\0${value}\0`));
    socket.on("error", () => socket.destroy());
    socket.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        const offset = started ? 1 : 0; // the first message has no type byte
        if (buffer.length < offset + 4) return;
        const length = offset + buffer.readInt32BE(offset);
        if (buffer.length < length) return;
        const packet = buffer.subarray(0, length);
        buffer = buffer.subarray(length);
        if (!started) {
          if (packet.readInt32BE(4) === 80877103) { socket.write("N"); continue; } // asks for TLS: not here
          started = true;
          socket.write(Buffer.concat([message("R", Buffer.alloc(4)), parameter("server_version", "17.0"), parameter("client_encoding", "UTF8"), parameter("DateStyle", "ISO, MDY"), parameter("integer_datetimes", "on"), message("Z", Buffer.from("I"))]));
        } else if (packet[0] === 0x58) { // Terminate
          socket.end();
        } else {
          queue = queue.then(async () => { const answer = await pg.execProtocolRaw(packet); if (!socket.destroyed) socket.write(answer); }).catch((error) => { console.error(`[database] ${error.message}`); socket.destroy(); });
        }
      }
    });
  });
  return listen(server);
}

/** The one call the app makes to the sign-in service in LOCAL_DEV_AUTH mode. Any password is accepted. */
function auth() {
  return listen(createHttpServer((request, response) => {
    if (!request.url.startsWith("/auth/v1/token")) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ access_token: "local", expires_in: 3600, user: { id: USER.id, email: USER.email, user_metadata: { display_name: USER.name, username: "verify.local" } } }));
  }));
}

const listen = (server) => new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", () => resolve(server.address().port)); });

const databasePort = await serve(await database());
const authPort = await auth();
const child = spawn(process.execPath, [`${ROOT}node_modules/next/dist/bin/next`, "dev", "-H", "localhost", "-p", String(PORT)], {
  cwd: ROOT,
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}`,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${authPort}`,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local",
    LOCAL_DEV_AUTH: "1", LOCAL_DEV_AUTH_EMAIL: USER.email, LOCAL_DEV_AUTH_PASSWORD: "local",
    DATABASE_URL: `postgres://postgres:local@127.0.0.1:${databasePort}/postgres`, DATABASE_POOL_MAX: "1", DATABASE_RLS_ROLE: "authenticated",
    // Set but empty, so Next does not fill them in from .env.local.
    SUPABASE_SERVICE_ROLE_KEY: "", SUPABASE_ACCESS_TOKEN: "", SUPABASE_DB_PASSWORD: "", SENTRY_DSN: "", VERIFY_PASSWORD: "",
  },
});
console.log(`local stack: http://localhost:${PORT} (in-memory data, signed in as ${USER.name})`);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill());
child.on("exit", (code) => process.exit(code ?? 0));
