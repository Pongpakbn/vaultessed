import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";

import { AppError } from "../../domain/errors";
import * as schema from "./schema";

/** Any Drizzle Postgres database (node-postgres in production, PGlite in tests). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// One pool per process, kept on globalThis so Next's dev reloads do not leak connections.
const globalForDb = globalThis as unknown as { __vaultessedDb?: Db };

/**
 * The shared database. Reads DATABASE_URL, so moving from Supabase to a Postgres in Docker is an env change.
 * Use the pooled (transaction) connection string on Vercel. The connection role bypasses RLS, so every query
 * must filter by the signed-in user's id (see the repositories).
 */
export function getDb(): Db {
  if (!globalForDb.__vaultessedDb) {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) throw AppError.unavailable("ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล (DATABASE_URL)");
    const pool = new Pool({ connectionString, max: Number(process.env.DATABASE_POOL_MAX ?? 3) });
    globalForDb.__vaultessedDb = drizzle({ client: pool, schema });
  }
  return globalForDb.__vaultessedDb;
}
