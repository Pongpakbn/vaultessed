// One scheduled run loads each user's snapshot once, however many jobs
// read it.

import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const loadFinanceSnapshot = vi.fn();
vi.mock("@/lib/data/dashboard-core", () => ({
  loadFinanceSnapshot: (...args: unknown[]) => loadFinanceSnapshot(...args),
}));

const { loadSnapshot } = await import("./shared");
import type { NotificationJobDeps } from "./shared";

function deps(snapshots?: NotificationJobDeps["snapshots"]): NotificationJobDeps {
  return {
    supabase: {} as SupabaseClient,
    push: async () => {},
    now: () => new Date("2026-10-01T03:00:00.000Z"),
    appUrl: "https://fin.example.com",
    snapshots,
  };
}

describe("loadSnapshot", () => {
  beforeEach(() => {
    loadFinanceSnapshot.mockReset();
    loadFinanceSnapshot.mockImplementation(async (_s, userId, month) => ({ userId, month }));
  });

  it("loads once per user and month within a run", async () => {
    const run = deps(new Map());
    await loadSnapshot(run, "u1", "2026-10-01");
    await loadSnapshot(run, "u1", "2026-10-01");
    await loadSnapshot(run, "u1", "2026-09-01");
    await loadSnapshot(run, "u2", "2026-10-01");
    expect(loadFinanceSnapshot).toHaveBeenCalledTimes(3);
  });

  it("loads every time when no run cache is given", async () => {
    const single = deps();
    await loadSnapshot(single, "u1", "2026-10-01");
    await loadSnapshot(single, "u1", "2026-10-01");
    expect(loadFinanceSnapshot).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failed load, so the next job retries", async () => {
    const run = deps(new Map());
    loadFinanceSnapshot.mockRejectedValueOnce(new Error("db down"));
    await expect(loadSnapshot(run, "u1", "2026-10-01")).rejects.toThrow("db down");
    await expect(loadSnapshot(run, "u1", "2026-10-01")).resolves.toEqual({
      userId: "u1",
      month: "2026-10-01",
    });
  });
});
