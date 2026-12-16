// Test helper: stands in for the API client so data-layer tests run without a server.
import { vi } from "vitest";

export const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
export const failure = (status: number, code: string, message: string, pgCode?: string) => reply(status, { error: { code, message, ...(pgCode ? { pgCode } : {}) } });

/** A `$get`/`$post`/... spy that resolves to a Response. */
export const endpoint = () => vi.fn(async (..._args: unknown[]): Promise<Response> => reply(200, []));
