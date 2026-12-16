import { sql, type SQL } from "drizzle-orm";

import type { Db } from "./client";
import { toAppError } from "./pg-error";

/** Runs `fn` for one signed-in user: the shape every service gets, so tests can swap the database. */
export type Scope = <T>(userId: string, fn: (tx: Db) => Promise<T>) => Promise<T>;

/** Role the transaction drops to so Row Level Security applies. "none" / "" turns it off (plain Postgres, no roles). */
function rlsRole(): string | null {
  const role = process.env.DATABASE_RLS_ROLE;
  if (role === undefined) return "authenticated";
  return role === "" || role === "none" ? null : role;
}

/**
 * One transaction acting as `userId`: it sets the claims Supabase's auth.uid() / current_user_id() read and drops to
 * the `authenticated` role, so RLS policies and RPC functions behave exactly as they did when the browser called
 * PostgREST with the user's token. Repositories still filter by user id; RLS is the second lock.
 * SET LOCAL semantics (set_config with is_local = true) keep this safe on a transaction pooler.
 */
export function createScope(db: Db): Scope {
  return async (userId, fn) => {
    try {
      return await db.transaction(async (tx) => {
        const claims = JSON.stringify({ sub: userId, role: "authenticated" });
        await tx.execute(sql`select set_config('request.jwt.claim.sub', ${userId}, true), set_config('request.jwt.claims', ${claims}, true)`);
        const role = rlsRole();
        if (role) await tx.execute(sql`select set_config('role', ${role}, true)`);
        return await fn(tx as unknown as Db);
      });
    } catch (error) {
      throw toAppError(error);
    }
  };
}

/** Rows of a raw query, whichever driver ran it. */
export async function rows<T>(tx: Db, query: SQL): Promise<T[]> {
  const result = (await tx.execute(query)) as unknown as { rows: T[] };
  return result.rows;
}

/** `(a, b, c)` with each value a bound parameter, for `in (...)`. */
export const list = (values: readonly (string | number)[]): SQL => sql`(${sql.join(values.map((v) => sql`${v}`), sql`, `)})`;
