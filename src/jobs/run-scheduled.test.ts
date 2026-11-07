// Dispatcher tests — which jobs each Bangkok time window runs. The
// stub's eligible list is EMPTY, so every executed job short-circuits
// after its worklist query: the assertions are purely about windows.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { runScheduledNotifications } from "./run-scheduled";
import type { NotificationJobDeps } from "./shared";

const ZERO = { sent: 0, skippedDuplicate: 0, failed: 0, usersConsidered: 0 };

function makeDeps(now: Date): NotificationJobDeps {
  const supabase = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => {
            const builder: Record<string, unknown> = {
              not: () => builder,
              eq: () => ({
                then: (resolve: (value: unknown) => unknown) =>
                  Promise.resolve().then(() => resolve({ data: [], error: null })),
              }),
            };
            return builder;
          },
        };
      }
      throw new Error(`unexpected table: ${table}`);
    },
  };
  return {
    supabase: supabase as unknown as SupabaseClient,
    push: async () => {},
    now: () => now,
    appUrl: "https://fin.example.com",
  };
}

describe("runScheduledNotifications", () => {
  it("morning window runs three morning jobs and leaves the retired review reminder disabled", async () => {
    // 09:05 Bangkok on Oct 3 — monthly self-gates to the 1st.
    const result = await runScheduledNotifications(
      makeDeps(new Date("2026-10-03T02:05:00.000Z"))
    );

    expect(result.window).toBe("morning");
    expect(result.dailySummary).toBeNull();
    expect(result.monthlySummary).toEqual(ZERO);
    expect(result.billReminder).toEqual(ZERO);
    expect(result.budgetWarning).toEqual(ZERO);
    expect(result.pendingReceiptReminder).toBeNull();
  });

  it("evening window (20:00+ BKK) runs the daily summary only", async () => {
    const result = await runScheduledNotifications(
      makeDeps(new Date("2026-10-03T13:05:00.000Z"))
    );

    expect(result.window).toBe("evening");
    expect(result.dailySummary).toEqual(ZERO);
    expect(result.monthlySummary).toBeNull();
    expect(result.billReminder).toBeNull();
    expect(result.budgetWarning).toBeNull();
    expect(result.pendingReceiptReminder).toBeNull();
  });

  it("before 09:00 Bangkok nothing runs", async () => {
    const result = await runScheduledNotifications(
      makeDeps(new Date("2026-10-03T00:05:00.000Z")) // 07:05 BKK
    );

    expect(result.window).toBe("idle");
    expect(result.dailySummary).toBeNull();
    expect(result.monthlySummary).toBeNull();
    expect(result.billReminder).toBeNull();
    expect(result.budgetWarning).toBeNull();
    expect(result.pendingReceiptReminder).toBeNull();
  });

  it("force runs four active jobs but never restarts the retired review reminder", async () => {
    const result = await runScheduledNotifications(
      makeDeps(new Date("2026-10-03T00:05:00.000Z")), // 07:05 BKK
      { force: true }
    );

    expect(result.window).toBe("forced");
    expect(result.dailySummary).toEqual(ZERO);
    expect(result.monthlySummary).toEqual(ZERO);
    expect(result.billReminder).toEqual(ZERO);
    expect(result.budgetWarning).toEqual(ZERO);
    expect(result.pendingReceiptReminder).toBeNull();
  });
});
