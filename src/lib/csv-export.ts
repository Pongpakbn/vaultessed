// The export column layout for each list page, and the browser download.

import { expenseCategory, incomeCategory } from "@/lib/transaction-analysis";
import { toCsv } from "@/lib/csv";
import { getStatusLabel, formatSource, formatSourceLabel } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";

export function expensesCsv(expenses: Expense[]): string {
  return toCsv(
    [
      "วันที่",
      "ไปยัง/รายการ",
      "หมวดหมู่",
      "จำนวนเงิน",
      "วิธีชำระเงิน",
      "สถานะ",
      "แหล่งที่มา",
      "หมายเหตุ",
      "หมวดวิเคราะห์", "ประเภทวิเคราะห์", "บัญชี", "อ้างอิงเงินคืน", "อ้างอิงเงินโอน",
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
      expenseCategory(e), e.analysis?.kind ?? "normal", e.analysis?.accountName ?? "", e.analysis?.refundExpenseId ?? "", e.analysis?.transferId ?? "",
    ])
  );
}

export function incomesCsv(incomes: Income[]): string {
  return toCsv(
    ["วันที่", "ประเภทรายรับ", "จำนวนเงิน", "ช่องทางบันทึก", "หมายเหตุ", "หมวดวิเคราะห์", "ประเภทวิเคราะห์", "บัญชี", "อ้างอิงเงินคืน", "อ้างอิงเงินโอน"],
    incomes.map((i) => [i.incomeDate, i.incomeType, i.amount, formatSourceLabel(i.source), i.note ?? "", incomeCategory(i), i.analysis?.kind ?? "normal", i.analysis?.accountName ?? "", i.analysis?.refundExpenseId ?? "", i.analysis?.transferId ?? ""])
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
