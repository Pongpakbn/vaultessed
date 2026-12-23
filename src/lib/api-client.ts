// The one place the browser talks to the Hono API: a type-safe client built from the server's route types.
// `import type` keeps all server code out of the browser bundle.
import { hc } from "hono/client";

import { SERVER_ERROR_MESSAGE, type ErrorCode } from "@/domain/errors";
import { askTokenRoute } from "@/lib/token-route";
import type { AppType } from "@/server/app";

let refreshing: Promise<boolean> | null = null;

/**
 * The Workspace access token lives a few minutes and only page navigations renew it (the proxy skips /api/v1), so a
 * tab left open would get 401 on the next save. On a 401 this asks /auth/token to renew the cookies once and repeats
 * the request; several requests failing together share one renewal. If the session is really over the 401 stands.
 */
export function withTokenRefresh(fetchImpl: typeof fetch = (...args) => fetch(...args)): typeof fetch {
  const renew = () => (refreshing ??= askTokenRoute(fetchImpl)
    .then((res) => res.ok, () => false)
    .finally(() => { refreshing = null; }));
  return async (input, init) => {
    // A request body can only be read once: keep a copy to send again.
    const again = input instanceof Request ? input.clone() : input;
    const res = await fetchImpl(input, init);
    if (res.status !== 401 || !(await renew())) return res;
    return fetchImpl(again, init);
  };
}

const saveListeners = new Set<() => void>();

/** Calls `listener` after every successful save through the API; returns the function that stops it. */
export function onApiSave(listener: () => void): () => void {
  saveListeners.add(listener);
  return () => { saveListeners.delete(listener); };
}

/** Tells the listeners about successful saves, so cached reads can be refreshed in one place instead of on every form. */
export function withSaveNotice(fetchImpl: typeof fetch): typeof fetch {
  return async (input, init) => {
    const res = await fetchImpl(input, init);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    // The profile holds no finance data, and it is POSTed on every page load (created when missing).
    const isProfile = new URL(input instanceof Request ? input.url : String(input), "http://local").pathname === "/api/v1/profile";
    if (res.ok && method.toUpperCase() !== "GET" && !isProfile) saveListeners.forEach(listener => listener());
    return res;
  };
}

/** Typed client rooted at /api/v1, e.g. `api.goals.$get()`. Same origin, so the session cookie goes along. */
export const api = hc<AppType>("/", { fetch: withSaveNotice(withTokenRefresh()) }).api.v1;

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
  return new ApiError(body?.error?.code ?? (res.status >= 500 ? "INTERNAL" : "BAD_REQUEST"), res.status, res.status >= 500 ? SERVER_ERROR_MESSAGE : body?.error?.message ?? "Something went wrong. Please try again", body?.error?.pgCode);
}
