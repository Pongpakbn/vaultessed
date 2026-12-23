// Framework-agnostic errors. Pure TypeScript: no Hono, Next or React imports.

export const ERROR_CODES = [
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "MIGRATION_MISSING",
  "UNAVAILABLE",
  "INTERNAL",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 500 | 503;

/** The one message a user sees when the server side fails (database down, not configured, 5xx), so every page says the same thing. Details go to the server log. */
export const SERVER_ERROR_MESSAGE = "The service is temporarily unavailable. Please try again later";

/** An expected failure with a stable code (for clients) and an HTTP status (for the transport). */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: ErrorStatus,
    message: string,
    /** SQLSTATE of the database error behind this one (e.g. 42883 for a function a migration has not created yet). */
    readonly pgCode?: string,
  ) {
    super(message);
    this.name = "AppError";
  }

  static badRequest(message: string) { return new AppError("BAD_REQUEST", 400, message); }
  static unauthorized(message = "Please sign in") { return new AppError("UNAUTHORIZED", 401, message); }
  static notFound(message: string) { return new AppError("NOT_FOUND", 404, message); }
  static conflict(message: string) { return new AppError("CONFLICT", 409, message); }
  static unavailable(message: string) { return new AppError("UNAVAILABLE", 503, message); }
}
