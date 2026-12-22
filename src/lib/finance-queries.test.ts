import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { financeKeys, refreshFinanceData, sourceStatus } from "./finance-queries";

const idle = { isError: false, isFetching: false, isPending: false, isPlaceholderData: false };

describe("sourceStatus", () => {
  it("shows a skeleton only while there is nothing right to show", () => {
    expect(sourceStatus({ ...idle, isPending: true, isFetching: true })).toBe("loading");
    expect(sourceStatus({ ...idle, isPlaceholderData: true, isFetching: true })).toBe("loading");
    expect(sourceStatus({ ...idle, isFetching: true })).toBe("ready");
  });
  it("reports a failed load, and loading again while it is retried", () => {
    expect(sourceStatus({ ...idle, isError: true })).toBe("error");
    expect(sourceStatus({ ...idle, isError: true, isFetching: true })).toBe("loading");
  });
});

describe("refreshFinanceData", () => {
  it("forgets closed pages, refreshes the open one, and leaves other data alone", async () => {
    const client = new QueryClient();
    client.setQueryData(financeKeys.incomes, ["old"]);
    client.setQueryData(["goals"], ["kept"]);
    const read = vi.fn(async () => ["new"]);
    client.setQueryData(financeKeys.bills, ["old"]);
    const stop = new QueryObserver(client, { queryKey: financeKeys.bills, queryFn: read, staleTime: Infinity }).subscribe(() => undefined);

    refreshFinanceData(client);

    expect(client.getQueryData(financeKeys.incomes)).toBeUndefined();
    expect(client.getQueryData(financeKeys.bills)).toEqual(["old"]);
    await vi.waitFor(() => expect(client.getQueryData(financeKeys.bills)).toEqual(["new"]));
    expect(client.getQueryData(["goals"])).toEqual(["kept"]);
    stop();
    client.clear();
  });
});
