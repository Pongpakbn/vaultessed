// The export column layout for each list page, and the browser download.

import { toCsv } from "@/lib/csv";
import { getStatusLabel, formatSource, formatSourceLabel } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";

export function expensesCsv(expenses: Expense[]): string {
  return toCsv(
    [
      "วันที่",
      "ร้านค้า/รายการ",
      "หมวดหมู่",
      "จำนวนเงิน",
      "วิธีชำระเงิน",
      "สถานะ",
      "แหล่งที่มา",
      "หมายเหตุ",
    ],
    expenses.map((e) => [
      e.expenseDate,
      e.merchantName ?? "",
      e.category,
      e.amount,
      e.paymentMethod ?? "",
      getStatusLabel(e.status),
      formatSource(e.source),
      e.note ?? "",
    ])
  );
}

export function incomesCsv(incomes: Income[]): string {
  return toCsv(
    ["วันที่", "ประเภทรายรับ", "จำนวนเงิน", "ช่องทางบันทึก", "หมายเหตุ"],
    incomes.map((i) => [i.incomeDate, i.incomeType, i.amount, formatSourceLabel(i.source), i.note ?? ""])
  );
}

export function downloadCsv(fileName: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Revoking synchronously can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
