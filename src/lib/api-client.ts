// The one place the browser talks to the Hono API: a type-safe client built from the server's route types.
// `import type` keeps all server code out of the browser bundle.
import { hc } from "hono/client";

import type { ErrorCode } from "@/domain/errors";
import type { AppType } from "@/server/app";

/** Typed client rooted at /api/v1, e.g. `api.goals.$get()`. Same origin, so the session cookie goes along. */
export const api = hc<AppType>("/").api.v1;

/** A failed API call: a stable `code` for logic, a Thai `message` safe to show. */
export class ApiError extends Error {
  constructor(readonly code: ErrorCode | "NETWORK", readonly status: number, message: string, readonly pgCode?: string) {
    super(message);
    this.name = "ApiError";
  }
}

/** Turns a non-ok response into an ApiError, reading the `{ error: { code, message } }` body when there is one. */
export async function toApiError(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as { error?: { code?: ErrorCode; message?: string; pgCode?: string } } | null;
  return new ApiError(body?.error?.code ?? (res.status >= 500 ? "INTERNAL" : "BAD_REQUEST"), res.status, body?.error?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง", body?.error?.pgCode);
}
