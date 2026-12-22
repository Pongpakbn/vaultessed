import type { Metadata } from "next";

import { BudgetsContent } from "@/components/budgets/budgets-content";

export const metadata: Metadata = {
  title: "Budgets",
};

export default function BudgetsPage() {
  return <BudgetsContent />;
}
