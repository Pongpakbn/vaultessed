import { AppError } from "../../domain/errors";

type DriverError = { code?: string; message?: string; cause?: DriverError } | null | undefined;

/** Drizzle wraps driver errors ("Failed query: ..."); the SQLSTATE and the database's own message are on the cause. */
function underlying(error: unknown): { code?: string; message: string } {
  const e = error as DriverError;
  const inner = e?.cause ?? e;
  return { code: inner?.code ?? e?.code, message: inner?.message ?? e?.message ?? "" };
}

/**
 * Database error -> AppError, keeping the SQLSTATE. Exceptions the migrations raise on purpose (P0001, e.g.
 * `account_not_found`) pass their token through as the message, so clients can map them to text. Anything
 * unrecognised is returned unchanged and becomes a 500.
 */
export function toAppError(error: unknown): unknown {
  if (error instanceof AppError) return error;
  const { code, message } = underlying(error);
  if (!code) return error;
  if (code === "P0001") return new AppError("BAD_REQUEST", 400, message, code);
  if (code === "23505") return new AppError("CONFLICT", 409, message, code);
  if (code === "42501") return new AppError("FORBIDDEN", 403, message, code);
  if (code.startsWith("23") || code.startsWith("22")) return new AppError("BAD_REQUEST", 400, message, code);
  // Undefined table, column or function: the database is behind the code (a migration has not been applied).
  if (["42P01", "42703", "42883"].includes(code)) return new AppError("MIGRATION_MISSING", 503, message, code);
  return error;
}
