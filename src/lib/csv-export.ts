// The export column layout for each list page, and the browser download.

import { expenseCategory, incomeCategory } from "@/lib/transaction-analysis";
import { toCsv } from "@/lib/csv";
import { getStatusLabel, formatSource, formatSourceLabel, formatCategory } from "@/lib/format";
import type { Expense, Income } from "@/types/finance";
import { storedLabel } from "@/lib/stored-labels";

export function expensesCsv(expenses: Expense[]): string {
  return toCsv(
    [
      "Date",
      "To/details",
      "Category",
      "Amount",
      "Payment method",
      "Status",
      "Source",
      "Note",
      "Report category", "Report type", "Account", "Refund reference", "Transfer reference",
    ],
    expenses.map((e) => [
      e.expenseDate,
      e.merchantName ?? "",
      formatCategory(e.category),
      e.amount,
      storedLabel(e.paymentMethod ?? ""),
      getStatusLabel(e.status),
      formatSource(e.source),
      e.note ?? "",
      formatCategory(expenseCategory(e)), e.analysis?.kind ?? "normal", e.analysis?.accountName ?? "", e.analysis?.refundExpenseId ?? "", e.analysis?.transferId ?? "",
    ])
  );
}

export function incomesCsv(incomes: Income[]): string {
  return toCsv(
    ["Date", "Income type", "Amount", "Recorded from", "Note", "Report category", "Report type", "Account", "Refund reference", "Transfer reference"],
    incomes.map((i) => [i.incomeDate, formatCategory(i.incomeType), i.amount, formatSourceLabel(i.source), i.note ?? "", formatCategory(incomeCategory(i)), i.analysis?.kind ?? "normal", i.analysis?.accountName ?? "", i.analysis?.refundExpenseId ?? "", i.analysis?.transferId ?? ""])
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
