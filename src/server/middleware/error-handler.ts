import { trace } from "@opentelemetry/api";
import type { Context, ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { Hook } from "@hono/zod-openapi";

import { AppError, type ErrorCode } from "../../domain/errors";
import type { ErrorBody } from "../../domain/schemas/common";

const body = (code: ErrorCode, message: string, issues?: { path: string; message: string }[], pgCode?: string): ErrorBody =>
  ({ error: { code, message, ...(pgCode ? { pgCode } : {}), ...(issues ? { issues } : {}) } });

const codeForStatus = (status: number): ErrorCode =>
  status === 401 ? "UNAUTHORIZED" : status === 403 ? "FORBIDDEN" : status === 404 ? "NOT_FOUND" : status === 409 ? "CONFLICT" : status < 500 ? "BAD_REQUEST" : "INTERNAL";

/** AppError / HTTPException -> JSON; anything else is recorded on the active OTel span and answered with a generic 500. */
export const errorHandler: ErrorHandler = (error, c) => {
  if (error instanceof AppError) return c.json(body(error.code, error.message, undefined, error.pgCode), error.status);
  if (error instanceof HTTPException) return c.json(body(codeForStatus(error.status), error.message), error.status as ContentfulStatusCode);
  trace.getActiveSpan()?.recordException(error);
  console.error("[api] unhandled error", error);
  return c.json(body("INTERNAL", "Something went wrong. Please try again"), 500);
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const notFoundHandler = (c: Context<any>) => c.json(body("NOT_FOUND", "This route was not found"), 404);

/** Zod request validation failures -> 400 BAD_REQUEST with the first message and every issue. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const validationHook: Hook<any, any, any, any> = (result, c) => {
  if (result.success) return;
  const issues = result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
  return c.json(body("BAD_REQUEST", issues[0]?.message ?? "Some details are not valid", issues), 400);
};
