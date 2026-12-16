import { describe, expect, it } from "vitest";

import { AppError } from "../../domain/errors";
import { createApp, type AppDeps } from "../app";

const deps = (over: Partial<AppDeps> = {}): AppDeps => ({
  verifyAuth: async () => { throw AppError.unauthorized(); },
  goals: {} as AppDeps["goals"],
  transactions: {} as AppDeps["transactions"],
  accounts: {} as AppDeps["accounts"],
  bills: {} as AppDeps["bills"],
  settings: {} as AppDeps["settings"],
  docs: true,
  ...over,
});

describe("GET /api/v1/health", () => {
  it("answers without signing in", async () => {
    const res = await createApp(deps()).request("/api/v1/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok" });
  });
});

describe("OpenAPI", () => {
  it("serves an OpenAPI 3.1 document that lists the goals endpoints", async () => {
    const res = await createApp(deps()).request("/api/v1/openapi.json");
    expect(res.status).toBe(200);
    const doc = await res.json();
    expect(doc.openapi).toMatch(/^3\.1/);
    expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(["/api/v1/health", "/api/v1/goals", "/api/v1/goals/{id}"]));
  });
  it("serves the Scalar docs page", async () => {
    const res = await createApp(deps()).request("/api/v1/docs");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
  });
  it("hides the spec and the docs when docs are off", async () => {
    const app = createApp(deps({ docs: false }));
    expect((await app.request("/api/v1/openapi.json")).status).toBe(404);
    expect((await app.request("/api/v1/docs")).status).toBe(404);
  });
});

describe("unknown routes", () => {
  it("answer 404 JSON", async () => {
    const res = await createApp(deps()).request("/api/v1/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});
