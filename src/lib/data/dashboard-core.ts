// Shared finance snapshot — the SINGLE implementation of the dashboard's month metrics. The API reads the rows in one
// transaction (GET /api/v1/dashboard/snapshot) and the pure logic in src/domain/finance/snapshot.ts works the numbers out,
// so the dashboard, settings and balance review can never drift apart.
import { api, toApiError } from "@/lib/api-client";
import { composeSnapshot, normalizeMonthStart, type FinanceSnapshot, type SnapshotInputs } from "@/domain/finance/snapshot";

export {
  composeSnapshot,
  SNAPSHOT_HISTORY_MONTHS,
  summarizeMonth,
  type CategoryExpenseSummary,
  type FinanceSnapshot,
  type MonthFlow,
  type MonthSummary,
  type SnapshotInputs,
} from "@/domain/finance/snapshot";

/** Loads the finance snapshot for one month. `now` is injected so the dashboard and tests share one clock. */
export async function loadFinanceSnapshot(monthStart: string, now: Date): Promise<FinanceSnapshot> {
  const month = normalizeMonthStart(monthStart);
  const res = await api.dashboard.snapshot.$get({ query: { month } });
  if (!res.ok) throw await toApiError(res);
  return composeSnapshot((await res.json()) as unknown as SnapshotInputs, month, now);
}
