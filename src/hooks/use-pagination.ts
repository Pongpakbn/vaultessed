"use client";

import { useState } from "react";

import { pageWindow, type PageSize } from "@/lib/pagination";

/**
 * Client-side paging over already loaded rows. The page returns to 1
 * whenever `resetKey` changes (filters, month) and clamps when rows are
 * removed from under it.
 */
export function usePagination<T>(rows: readonly T[], resetKey: string, focusIndex = 0) {
  const [requested, setRequested] = useState({ key: resetKey, page: 1 });
  const [pageSize, setPageSize] = useState<PageSize>(10);
  const view = pageWindow(
    rows.length,
    requested.key === resetKey ? requested.page : Math.floor(Math.max(0, focusIndex) / pageSize) + 1,
    pageSize
  );

  return {
    ...view,
    pageSize,
    total: rows.length,
    rows: rows.slice(view.start, view.end),
    setPage: (page: number) => setRequested({ key: resetKey, page }),
    setPageSize: (size: PageSize) => {
      setPageSize(size);
      setRequested({ key: resetKey, page: 1 });
    },
  };
}

export type Pagination = Omit<ReturnType<typeof usePagination>, "rows">;
