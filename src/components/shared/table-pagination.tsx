"use client";

import { Pagination } from "@pongpakbn/ui";

import type { Pagination as PaginationState } from "@/hooks/use-pagination";
import { PAGE_SIZES, pageRangeLabel, type PageSize } from "@/lib/pagination";

/** Range text, rows-per-page select, and prev/next under a paged list. */
export function TablePagination({ pagination }: { pagination: PaginationState }) {
  const { page, pageCount, pageSize, total, setPage, setPageSize } = pagination;
  if (total <= PAGE_SIZES[0]) return null;

  return (
    <div className="border-t px-4 py-3">
    <Pagination
      page={page}
      pageCount={pageCount}
      onPageChange={setPage}
      summary={pageRangeLabel(pagination, total)}
      pageSizeOptions={[...PAGE_SIZES]}
      pageSize={pageSize}
      onPageSizeChange={(size) => setPageSize(size as PageSize)}
    />
    </div>
  );
}
