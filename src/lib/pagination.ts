import { plural } from "@/lib/plural";

export const PAGE_SIZES = [10, 20, 50] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

/** One page of a list: 1-based page clamped into range, row slice [start, end). */
export type PageWindow = {
  page: number;
  pageCount: number;
  start: number;
  end: number;
};

export function pageWindow(total: number, page: number, pageSize: PageSize): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * pageSize;
  return { page: current, pageCount, start, end: Math.min(start + pageSize, total) };
}

/** "Showing 11–20 of 87 entries" */
export function pageRangeLabel({ start, end }: PageWindow, total: number): string {
  return `Showing ${start + 1}–${end} of ${plural(total, "entry", "entries")}`;
}
