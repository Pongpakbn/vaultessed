import type { Metadata } from "next";

import { ExpenseImportContent } from "@/components/expenses/expense-import-content";

export const metadata: Metadata = {
  title: "นำเข้ารายจ่ายและรายรับ",
};

export default function ExpenseImportPage() {
  return <ExpenseImportContent />;
}
