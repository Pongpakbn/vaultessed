import { AppError } from "../../domain/errors";
import type { Db } from "./client";
import { toAppError } from "./pg-error";

/** Runs `fn` in a savepoint so a failure (e.g. a column or function an older database lacks) does not abort the surrounding transaction. */
export async function attempt<T>(tx: Db, fn: (s: Db) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try { return { ok: true, value: await tx.transaction((s) => fn(s as unknown as Db)) }; } catch (error) { return { ok: false, error: toAppError(error) }; }
}

/** SQLSTATE 42703: the database has no such column (a migration has not been applied). */
export const missingColumn = (error: unknown) => error instanceof AppError && error.pgCode === "42703";
/** SQLSTATE 42883: the database has no such function (or argument list). */
export const missingFunction = (error: unknown) => error instanceof AppError && error.pgCode === "42883";
