"use client";

import { Pencil, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Income } from "@/types/finance";

/**
 * Income list — a full table on desktop and stacked cards on mobile,
 * both with edit/delete actions per row.
 */
export function IncomeTable({
  incomes,
  onEdit,
  onDelete,
}: {
  incomes: Income[];
  onEdit: (income: Income) => void;
  onDelete: (income: Income) => void;
}) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>วันที่</TableHead>
              <TableHead>ประเภทรายรับ</TableHead>
              <TableHead>แหล่งที่มา</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>หมายเหตุ</TableHead>
              <TableHead className="w-[96px] text-right">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {incomes.map((income) => (
              <TableRow key={income.id}>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDate(income.incomeDate)}
                </TableCell>
                <TableCell className="font-medium">{income.incomeType}</TableCell>
                <TableCell className="max-w-[220px] truncate">
                  {income.source}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-success-strong">
                  +{formatCurrency(income.amount)}
                </TableCell>
                <TableCell className="max-w-[220px] truncate text-muted-foreground">
                  {income.note ?? (
                    <span className="text-muted-foreground/60">—</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onEdit(income)}
                      aria-label={`แก้ไขรายรับ ${income.source}`}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => onDelete(income)}
                      aria-label={`ลบรายรับ ${income.source}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile cards */}
      <ul className="space-y-3 md:hidden">
        {incomes.map((income) => (
          <li key={income.id} className="rounded-lg border p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {income.incomeType}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {formatDate(income.incomeDate)} · {income.source}
                </p>
              </div>
              <span className="shrink-0 text-sm font-bold tabular-nums text-success-strong">
                +{formatCurrency(income.amount)}
              </span>
            </div>

            {income.note ? (
              <p className="mt-1.5 truncate text-xs text-muted-foreground">
                {income.note}
              </p>
            ) : null}

            <div className="mt-2 flex justify-end gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onEdit(income)}
                aria-label={`แก้ไขรายรับ ${income.source}`}
              >
                <Pencil className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive"
                onClick={() => onDelete(income)}
                aria-label={`ลบรายรับ ${income.source}`}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
