"use client";

import { useId } from "react";

import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Pagination as PaginationState } from "@/hooks/use-pagination";
import { PAGE_SIZES, pageRangeLabel, type PageSize } from "@/lib/pagination";

/** Range text, rows-per-page select, and prev/next under a paged list. */
export function TablePagination({ pagination }: { pagination: PaginationState }) {
  const { page, pageCount, pageSize, total, setPage, setPageSize } = pagination;
  const labelId = useId();
  if (total <= PAGE_SIZES[0]) return null;

  return (
    <div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-text-secondary tabular-nums" aria-live="polite">
        {pageRangeLabel(pagination, total)}
      </p>
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="flex items-center gap-2">
          <span id={labelId} className="text-sm text-text-secondary">
            ต่อหน้า
          </span>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => setPageSize(Number(value) as PageSize)}
          >
            <SelectTrigger aria-label="ต่อหน้า" className="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Pagination className="mx-0 w-auto">
          <PaginationContent className="gap-1">
            <PaginationItem>
              <PaginationPrevious
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              />
            </PaginationItem>
            <PaginationItem>
              <span className="px-2 text-sm tabular-nums">
                {page} / {pageCount}
              </span>
            </PaginationItem>
            <PaginationItem>
              <PaginationNext
                disabled={page >= pageCount}
                onClick={() => setPage(page + 1)}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  );
}
