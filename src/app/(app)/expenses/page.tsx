import type { Metadata } from "next";

import { ExpensesContent } from "@/components/expenses/expenses-content";

export const metadata: Metadata = {
  title: "รายจ่าย",
};

export default function ExpensesPage() {
  return <ExpensesContent />;
}
