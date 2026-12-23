import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

let search = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(search) }));

import { useNewestMonth } from "./use-newest-month";

type Row = { date: string };
const KEY = ["rows"];

/** The status on the first draw. `rows` is the whole list when it is already known; undefined while it still loads. */
function statusOf({ rows, monthEmpty = true }: { rows?: Row[]; monthEmpty?: boolean }) {
  const client = new QueryClient();
  if (rows) client.setQueryData(KEY, rows);
  function Probe() {
    const { status } = useNewestMonth<Row>({
      monthEmpty, currentMonth: "2026-12-01", months: ["2026-12-01", "2026-11-01"], incomeDay: null, setMonth: () => undefined,
      queryKey: KEY, queryFn: async () => rows ?? [], dateOf: row => row.date,
    });
    return status;
  }
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(Probe)));
}

describe("useNewestMonth", () => {
  afterEach(() => { search = ""; });

  it("is loading, not empty, while an empty month waits for the other months", () => {
    expect(statusOf({})).toBe("loading");
  });

  it("stays loading when another month is about to open", () => {
    expect(statusOf({ rows: [{ date: "2026-11-05" }] })).toBe("loading");
  });

  it("is ready once there is certainly nothing to show", () => {
    expect(statusOf({ rows: [] })).toBe("ready");
  });

  it("does not hold back a month that has rows, or one that was chosen", () => {
    expect(statusOf({ monthEmpty: false })).toBe("ready");
    search = "month=2026-11-01";
    expect(statusOf({})).toBe("ready");
  });
});
