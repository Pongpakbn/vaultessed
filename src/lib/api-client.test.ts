import { describe, expect, it, vi } from "vitest";

import { withTokenRefresh } from "./api-client";

const res = (status: number) => new Response(status === 204 ? null : "{}", { status });
const make = (replies: Record<string, Response[]>) => vi.fn<typeof fetch>(async (input) => {
  const url = String(input);
  const queue = replies[url];
  if (!queue?.length) throw new Error(`unexpected ${url}`);
  return queue.shift()!;
});

describe("withTokenRefresh", () => {
  it("passes a successful response through without renewing", async () => {
    const f = make({ "/api/v1/goals": [res(200)] });
    expect((await withTokenRefresh(f)("/api/v1/goals")).status).toBe(200);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("renews the session once on 401 and repeats the request with the same body", async () => {
    const f = make({ "/api/v1/goals": [res(401), res(201)], "/auth/token": [res(200)] });
    const out = await withTokenRefresh(f)("/api/v1/goals", { method: "POST", body: '{"a":1}' });
    expect(out.status).toBe(201);
    expect(f.mock.calls.map((c) => String(c[0]))).toEqual(["/api/v1/goals", "/auth/token", "/api/v1/goals"]);
    expect(f.mock.calls[1][1]).toMatchObject({ method: "POST", credentials: "same-origin" });
    expect(f.mock.calls[2][1]).toMatchObject({ method: "POST", body: '{"a":1}' });
  });
  it("keeps the 401 when the session cannot be renewed, and does not retry", async () => {
    for (const renewal of [res(401), res(503)]) {
      const f = make({ "/api/v1/goals": [res(401)], "/auth/token": [renewal] });
      expect((await withTokenRefresh(f)("/api/v1/goals")).status).toBe(401);
      expect(f).toHaveBeenCalledTimes(2);
    }
    const down = vi.fn<typeof fetch>(async (input) => { if (String(input) === "/auth/token") throw new Error("offline"); return res(401); });
    expect((await withTokenRefresh(down)("/api/v1/goals")).status).toBe(401);
  });
  it("does not loop when the repeated request is still 401", async () => {
    const f = make({ "/api/v1/goals": [res(401), res(401)], "/auth/token": [res(200)] });
    expect((await withTokenRefresh(f)("/api/v1/goals")).status).toBe(401);
    expect(f).toHaveBeenCalledTimes(3);
  });
  it("shares one renewal between requests that fail together", async () => {
    const f = make({ "/api/v1/a": [res(401), res(200)], "/api/v1/b": [res(401), res(200)], "/auth/token": [res(200)] });
    const wrapped = withTokenRefresh(f);
    const [a, b] = await Promise.all([wrapped("/api/v1/a"), wrapped("/api/v1/b")]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(f.mock.calls.filter((c) => String(c[0]) === "/auth/token")).toHaveLength(1);
  });
});
